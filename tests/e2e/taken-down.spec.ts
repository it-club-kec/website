import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { openSession } from '../support/sessions'
import { sql, tag } from '../support/sql'

const run = tag()
let stop = () => {}
test.afterAll(() => {
  stop()
  sql(`delete from public.posts where slug like '%-${run}'`)
  removePeople()
})

/** A server of its own, whose database gives one kind of answer only when it is let go. */
async function serverThatWaits(hold: (address: string) => boolean) {
  const { promise: letGo, resolve: go } = Promise.withResolvers<void>()
  const { promise: isHeld, resolve: held } = Promise.withResolvers<void>()
  const database = createServer(async (request, answer) => {
    const body = await new Response(request as never).arrayBuffer()
    const headers = new Headers(request.headers as Record<string, string>)
    for (const name of ['host', 'connection', 'content-length', 'transfer-encoding']) {
      headers.delete(name)
    }
    const { method, url = '' } = request
    const real = await fetch(process.env.SUPABASE_URL + url, {
      method,
      headers,
      body: body.byteLength ? body : undefined,
    })
    const words = Buffer.from(await real.arrayBuffer())
    if (hold(url)) {
      held()
      await letGo
    }
    const kept = [...real.headers].filter(([name]) => !/^content-(length|encoding)$/.test(name))
    answer.writeHead(real.status, Object.fromEntries(kept)).end(words)
  })
  const free = createServer()
  await new Promise<void>((done) => database.listen(0, '127.0.0.1', done))
  await new Promise<void>((done) => free.listen(0, done))
  const { port } = free.address() as AddressInfo
  await new Promise((done) => free.close(done))
  const SUPABASE_URL = `http://127.0.0.1:${(database.address() as AddressInfo).port}`
  const next = ['node_modules/next/dist/bin/next', 'start', '-p', String(port)]
  const site = spawn(process.execPath, next, { env: { ...process.env, SUPABASE_URL } })
  stop = () => {
    site.kill()
    database.closeAllConnections()
    database.close()
  }
  await new Promise<void>((done) =>
    site.stdout.on('data', (s) => `${s}`.includes('Ready') && done()),
  )
  return { address: `http://localhost:${port}`, isHeld, go }
}

test.skip(({ isMobile }) => isMobile, 'it is about the server, not about the screen')

test('@db a page that is being built while it is taken down does not stay', async ({ browser }) => {
  test.setTimeout(60_000)
  const slug = `taken-down-${run}`
  const { id: author } = await makePerson('writer')
  const id =
    sql(`insert into public.posts (kind, slug, title, summary, author, blocks, state, published_at)
    values ('guide', '${slug}', 'Take me down', 'Soon gone.', '${author}',
      '[{"type":"heading","text":"One"}]', 'published', now()) returning id`)
  const { address, isHeld, go } = await serverThatWaits((url) => url.includes(`eq.${slug}`))
  const context = await browser.newContext()
  await openSession(context, await makePerson('admin'), true)
  const admin = await context.newPage()
  await admin.goto(`${address}/dashboard/guides/${id}`)
  await admin.getByRole('button', { name: 'More for this guide' }).click()

  const visit = async () => (await fetch(`${address}/guides/${slug}`)).status
  const first = visit()
  await isHeld
  await admin.getByRole('menuitem', { name: 'Take off the site' }).click()
  await expect(admin.getByText('It is a draft again and not on the site')).toBeVisible()
  go()
  expect(await first).toBe(200)
  await expect.poll(visit, { timeout: 15_000, intervals: [1_000] }).toBe(404)
  await context.close()
})
