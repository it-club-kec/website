// Stands in for Supabase where there is no database, such as on GitHub.
//
//   node tests/replay/server.mjs replay -- pnpm check:build     answers from answers.json
//   node tests/replay/server.mjs replay                         the same, and keeps running
//   node tests/replay/server.mjs record                         makes answers.json again
//
// The command after -- runs with SUPABASE_URL pointing here, and this stops with it. Record again
// when a query, a page or the made-up data changed. It needs the local Supabase, passes everything on
// to it, and saves only what any visitor may read: never a request with a login or the secret key.
import { execFileSync, spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { loadEnvFile } from 'node:process'
import { fileURLToPath } from 'node:url'
import { daysSince, nameOf, readable, shiftDays } from './answers.mjs'

const file = fileURLToPath(new URL('./answers.json', import.meta.url))
const port = Number(process.env.REPLAY_PORT ?? 55390)
const [mode, , ...given] = process.argv.slice(2)
const everything =
  'pnpm vitest run --project integration reads && pnpm check:build && pnpm test:e2e --workers=2'
const command = mode === 'record' && !given.length ? ['sh', '-c', everything] : given

const missing = new Set()

const readBody = async (request) => {
  const parts = []
  for await (const part of request) parts.push(part)
  return Buffer.concat(parts)
}
const send = (response, status, answer, type = 'application/json') => {
  response.writeHead(status, { 'Content-Type': type })
  response.end(type === 'application/json' ? JSON.stringify(answer) : answer)
}

function replay() {
  const { seededAt, answers } = JSON.parse(readFileSync(file, 'utf8'))
  const days = daysSince(seededAt, Date.now())
  const known = new Map(answers.map((one) => [nameOf(one), one]))
  const picture =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="9"><path d="M0 0h16v9H0z" fill="gray"/></svg>'

  return async (request, response) => {
    const { method, url } = request
    if (url.startsWith('/storage/v1/object/public/'))
      return send(response, 200, picture, 'image/svg+xml')
    const name = nameOf({ method, path: readable(url), body: (await readBody(request)).toString() })
    const found = known.get(name)
    if (found) return send(response, 200, shiftDays(found.answer, days))
    missing.add(name)
    console.error(`Not recorded: ${name}`)
    send(response, 404, { code: 'REPLAY', message: `Not recorded: ${method} ${url}` })
  }
}

async function record() {
  loadEnvFile('.env.local')
  const { SUPABASE_URL: supabase, SUPABASE_PUBLISHABLE_KEY: key } = process.env
  if (
    !/^http:\/\/(127\.0\.0\.1|localhost):/.test(supabase ?? '') ||
    new URL(supabase).port === `${port}`
  )
    throw new Error('SUPABASE_URL in .env.local must be the local Supabase.')

  const years = await fetch(
    `${supabase}/rest/v1/club_years?select=updated_at&order=updated_at&limit=1`,
    {
      headers: { apikey: key },
    },
  )
  const [{ updated_at: seededAt }] = await years.json()
  if (daysSince(seededAt, Date.now()) > 0)
    throw new Error('The made-up data is older than a day. Reset the local database first.')

  const answers = new Map()
  const forVisitors = ({ apikey, authorization }) =>
    apikey === key && (!authorization || authorization === `Bearer ${key}`)

  const save = () => {
    // The random tag at the end of a name in tests/support/people.ts.
    const strange = [...answers.values()].map((one) =>
      JSON.stringify(one).match(/.{0,80}-[0-9a-f]{10}\b/),
    )
    const [found] = strange.filter(Boolean)
    if (found)
      throw new Error(`Not saved: rows of another test were in the answers, such as ${found[0]}`)
    const sorted = [...answers].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, one]) => one)
    writeFileSync(file, JSON.stringify({ seededAt, answers: sorted }))
    execFileSync('node_modules/.bin/prettier', ['--write', '--log-level', 'warn', file])
    console.warn(`Saved ${sorted.length} answers.`)
  }

  const answer = async (request, response) => {
    const { method, url, headers } = request
    const body = await readBody(request)
    const passed = Object.entries(headers).filter(
      ([name]) => !['host', 'connection', 'content-length', 'accept-encoding'].includes(name),
    )
    const real = await fetch(supabase + url, {
      method,
      headers: Object.fromEntries(passed),
      body: body.length ? body : undefined,
      redirect: 'manual',
    })
    const data = Buffer.from(await real.arrayBuffer())
    if (url.startsWith('/rest/v1/') && forVisitors(headers)) {
      if (real.ok) {
        const one = { method, path: readable(url), body: body.toString(), answer: JSON.parse(data) }
        answers.set(nameOf(one), one)
      } else console.error(`Not saved, it answered ${real.status}: ${method} ${url}`)
    }
    for (const [name, value] of real.headers)
      if (!['content-encoding', 'content-length', 'transfer-encoding', 'connection'].includes(name))
        response.appendHeader(name, value)
    response.writeHead(real.status).end(data)
  }
  return { answer, save }
}

if (mode !== 'record' && mode !== 'replay') throw new Error('Say "record" or "replay" first.')
const recorder = mode === 'record' ? await record() : null
const answer = recorder?.answer ?? replay()

const server = createServer((request, response) => {
  answer(request, response).catch((error) => {
    console.error(error)
    send(response, 502, { code: 'REPLAY', message: 'The local Supabase does not answer.' })
  })
})
server.listen(port, '127.0.0.1', () => {
  const address = `http://127.0.0.1:${server.address().port}`
  console.warn(`${mode} on ${address}`)
  if (!command.length) return
  // Through a shell, because some computers install pnpm as a plain shell script.
  const child = spawn('sh', ['-c', '"$@"', 'sh', ...command], {
    stdio: 'inherit',
    env: { ...process.env, SUPABASE_URL: address, SUPABASE_REPLAY: mode },
  })
  child.on('exit', (code) => {
    if (code === 0) recorder?.save()
    if (missing.size)
      console.error(
        `\n${missing.size} requests are not in tests/replay/answers.json:\n${[...missing].join('\n')}\nWith a local Supabase, run: node tests/replay/server.mjs record`,
      )
    const failed = code !== 0 || missing.size > 0
    process.exit(failed ? code || 1 : 0)
  })
})
