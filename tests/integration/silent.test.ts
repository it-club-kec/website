import '../support/request'
import { afterEach, expect, test, vi } from 'vitest'
import { adminDb } from '@/lib/db/admin'
import { oneTimeDb } from '@/lib/db/one-time'
import { publicDb } from '@/lib/db/public'
import { sessionDb } from '@/lib/db/session'
import { browser } from '../support/request'

afterEach(() => vi.restoreAllMocks())

test('nobody waits longer than 8 seconds for a silent database, file storage or login server', async () => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(
    (_, init) =>
      new Promise((_, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
      }),
  )
  const inAnHour = Math.floor(Date.now() / 1000) + 3600
  const session = { access_token: 'a.b.c', refresh_token: 'x', expires_at: inAnHour, user: {} }
  const cookie = `base64-${Buffer.from(JSON.stringify(session)).toString('base64url')}`
  browser.cookies.set('sb-127-auth-token', cookie)
  const db = await sessionDb()
  const once = await oneTimeDb()
  const start = Date.now()
  const answers = await Promise.all([
    adminDb.rpc('health'),
    adminDb.storage.from('site').remove(['x']),
    adminDb.auth.admin.listUsers(),
    publicDb.from('events').insert({} as never),
    db.from('events').insert({} as never),
    db.auth.getUser(),
    // The library repeats reads on its own, which made 8 seconds almost 40.
    adminDb.from('events').select(),
    publicDb.from('events').select(),
    db.from('events').select(),
    once.from('events').select(),
  ])
  expect(answers.map(({ error }) => Boolean(error))).toEqual(Array(10).fill(true))
  expect(fetch).toHaveBeenCalled()
  expect(Date.now() - start).toBeLessThan(9_500)
  expect(Date.now() - start).toBeGreaterThan(7_000)
})

test('a read that breaks at once is asked once more, and nothing else is', async () => {
  const send = vi.spyOn(globalThis, 'fetch')
  const breaks = () => send.mockRejectedValueOnce(new TypeError('fetch failed'))
  const isBusy = () =>
    send.mockResolvedValueOnce(new Response('', { status: 503, headers: { 'Retry-After': '60' } }))
  for (const [once, twice] of [
    [breaks, breaks],
    [isBusy, isBusy],
  ] as const) {
    send.mockReset().mockResolvedValue(Response.json([]))
    once()
    expect((await publicDb.from('events').select()).error).toBeNull()
    expect(send).toHaveBeenCalledTimes(2)

    send.mockReset()
    once()
    twice()
    expect((await adminDb.from('events').select()).error).not.toBeNull()
    expect(send).toHaveBeenCalledTimes(2)

    send.mockReset()
    once()
    expect((await adminDb.from('events').insert({} as never)).error).not.toBeNull()
    expect(send).toHaveBeenCalledTimes(1)
  }
})
