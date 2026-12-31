import { chromium } from '@playwright/test'
import { setTimeout as wait } from 'node:timers/promises'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { asBytes, codeHash, flagHash, newTeamCode } from '@/features/dristi/secrets'
import { festivalEvent, removeFromFestival, setFlag } from '../support/dristi'
import { onlyHere, sql, tag } from '../support/sql'

// The busiest minute of Dristi, against `next start` and the local database. TESTING.md says how to run it.
const site = `http://localhost:${process.env.PORT ?? 3100}`
const screens = 300
const flagsPerSecond = 10
const seconds = 60

const run = tag()
const flag = `KEC{load_${run}}`
const teams: { name: string; code: string }[] = []
const challenges: number[] = []
const path = `/dristi/ctf/load0-${run}`
let sendFlag: (team: number, challenge: number) => Promise<string>

async function timed<T>(times: number[], work: () => Promise<T>) {
  const start = performance.now()
  const answer = await work()
  times.push(performance.now() - start)
  return answer
}
function report(name: string, times: number[]) {
  const sorted = times.toSorted((a, b) => a - b)
  const at = (part: number) => Math.round(sorted[Math.ceil(sorted.length * part) - 1] ?? 0)
  const words = `${sorted.length} answers, half in ${at(0.5)} ms, 95% in ${at(0.95)} ms, slowest ${at(1)} ms`
  process.stdout.write(`${name}: ${words}\n`)
}
const board = async () => {
  const answer = await fetch(`${site}/api/live/ctf`)
  await answer.arrayBuffer()
  return answer.status
}

beforeAll(async () => {
  onlyHere(process.env.SUPABASE_URL)
  const event = festivalEvent('dristi-ctf')
  for (let n = 0; n < 7; n++) {
    const id = Number(
      sql(`insert into public.challenges
          (event_id, slug, title, category, points, opens_at, closes_at, state)
        values (${event}, 'load${n}-${run}', 'Load ${n}', 'misc', 10,
          now() - interval '1 hour', now() + interval '1 hour', 'published') returning id`),
    )
    challenges.push(id)
    setFlag(id, flagHash(id, flag))
  }
  // One more than needed: the sample below uses up one of the six tries that a team has in a minute.
  const codes = Array.from({ length: 101 }, (_, n) => newTeamCode(run, String(n)))
  const rows = codes.map((code, n) => `('Load${n} ${run}', '${asBytes(codeHash(code))}'::bytea)`)
  sql(`insert into public.teams (event_id, name)
      select ${event}, name from (values ${rows.join()}) made (name, hash);
    insert into private.team_codes (team_id, code_hash)
      select t.id, hash from (values ${rows.join()}) made (name, hash) join public.teams t using (name)`)
  teams.push(...codes.map((code, n) => ({ name: `Load${n} ${run}`, code })))

  // One real press shows how the browser sends a flag. Every other one is a copy of it.
  const browser = await chromium.launch()
  const page = await browser.newPage()
  await page.goto(site + path)
  const pressed = page.waitForRequest((one) => 'next-action' in one.headers())
  await page.getByLabel('Team code').fill(teams[100]!.code)
  await page.getByLabel('Flag').fill('KEC{x}')
  await page.getByRole('button', { name: 'Submit flag' }).click()
  const request = await pressed
  await request.response()
  const { 'content-type': type = '', ...sent } = request.headers()
  const body = request.postData() ?? ''
  await browser.close()

  sendFlag = async (team, challenge) => {
    const answer = await fetch(site + path, {
      method: 'POST',
      headers: {
        'content-type': type,
        'next-action': sent['next-action'] ?? '',
        'next-router-state-tree': sent['next-router-state-tree'] ?? '',
        origin: site,
        'x-forwarded-for': `10.9.0.${team}`,
      },
      body: body
        .replace(teams[100]!.code, teams[team]!.code)
        .replace('KEC{x}', flag)
        .replace(`"challenge":${challenges[0]}`, `"challenge":${challenges[challenge]}`),
    })
    const words = /"(?:result|problem)":"(\w+)"/.exec(await answer.text())
    return words?.[1] ?? `status ${answer.status}`
  }
}, 60_000)

afterAll(() =>
  removeFromFestival(
    teams.map(({ name }) => name),
    challenges,
  ),
)

test('300 screens and 10 flags a second for one minute', { timeout: 100_000 }, async () => {
  const boards: number[] = []
  const flags: number[] = []
  const end = Date.now() + seconds * 1000
  const watching = Array.from({ length: screens }, async () => {
    const answers: number[] = []
    await wait(Math.random() * 30_000)
    while (Date.now() < end) {
      answers.push(await timed(boards, board))
      await wait(30_000 + Math.random() * 10_000)
    }
    return answers
  })
  const sending = Array.from({ length: flagsPerSecond * seconds }, async (_, n) => {
    await wait((n * 1000) / flagsPerSecond)
    return timed(flags, () => sendFlag(n % 100, Math.floor(n / 100)))
  })
  const [seen, answers] = await Promise.all([Promise.all(watching), Promise.all(sending)])
  report('boards', boards)
  report('flags', flags)
  expect(new Set(answers)).toEqual(new Set(['solved']))
  expect(new Set(seen.flat())).toEqual(new Set([200]))
  const total = `select sum(points) from public.scoreboard where name like 'Load% ${run}'`
  expect(Number(sql(total))).toBe(flagsPerSecond * seconds * 10)
})

test('one right flag, 50 times in the same moment, counts once', async () => {
  const answers = await Promise.all(Array.from({ length: 50 }, () => sendFlag(1, 6)))
  expect(answers.filter((answer) => answer === 'solved')).toHaveLength(1)
  expect(sql(`select points from public.scoreboard where name = 'Load1 ${run}'`)).toBe('70')
})
