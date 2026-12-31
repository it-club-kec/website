import { NextRequest } from 'next/server'
import { afterAll, afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest'
import { changeName } from '@/features/account/settings-actions'
import { currentAccount } from '@/lib/auth/staff'
import { proxy } from '@/proxy'
import { logIn, makePerson, removePeople, sql } from '../support/people'
import { browser } from '../support/request'

const log = vi.spyOn(console, 'error').mockImplementation(() => {})
beforeEach(() => browser.cookies.clear())
afterEach(() => {
  vi.useRealTimers()
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/example\.test|eyJ|refresh_token/)
})
afterAll(removePeople)

/** The token of a session runs for an hour. Then the login server gives a new one. */
const anHourLater = () => vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 61 * 60_000 })
const openDashboard = (more = {}) => {
  const cookie = [...browser.cookies].map(([name, value]) => `${name}=${value}`).join('; ')
  const headers = { cookie, ...more }
  return proxy(new NextRequest('http://localhost:3000/dashboard', { headers }))
}
/** Next hands the headers of the proxy to the page under this name. */
const toldPage = (answer: Response) => answer.headers.get('x-middleware-request-x-login-busy')
const realFetch = globalThis.fetch

for (const [answer, reply] of [
  ['429', async () => Response.json({ code: 'over_request_rate_limit' }, { status: 429 })],
  ['500', async () => Response.json({ code: 'unexpected_failure' }, { status: 500 })],
  ['nothing', () => Promise.reject(new TypeError('fetch failed'))],
] as const) {
  test(`nobody is logged out because the login server says ${answer} at a renewal`, async () => {
    await logIn(await makePerson('writer'))
    const before = new Map(browser.cookies)
    anHourLater()
    const busy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((input, init) =>
        String(input).includes('/auth/v1/') ? reply() : realFetch(input, init),
      )
    onTestFinished(() => busy.mockRestore())
    const start = performance.now()
    await expect(currentAccount()).rejects.toBeDefined()
    expect(await changeName({ name: 'New Name' })).toMatchObject({ problem: 'failed' })
    const page = await openDashboard()
    expect(page.status).toBe(200)
    expect(page.headers.get('set-cookie')).toBeNull()
    expect(toldPage(page)).toBe('1')
    expect(performance.now() - start).toBeLessThan(5_000)
    expect(browser.cookies).toEqual(before)

    busy.mockRestore()
    vi.useRealTimers()
    expect(await currentAccount()).toMatchObject({ role: 'writer' })
    expect(toldPage(await openDashboard({ 'x-login-busy': '1' }))).toBeNull()
  })
}

test('the page does not wait a second time for a login server that did not answer the proxy', async () => {
  await logIn(await makePerson('writer'))
  browser.headers = { 'x-login-busy': '1' }
  onTestFinished(() => void (browser.headers = {}))
  const send = vi.spyOn(globalThis, 'fetch')
  onTestFinished(() => send.mockRestore())
  await expect(currentAccount()).rejects.toThrow(/busy/)
  expect(send).not.toHaveBeenCalled()
})

test('a session that has ended is not renewed, and its cookies go', async () => {
  const person = await makePerson('writer')
  await logIn(person)
  sql(`delete from auth.sessions where user_id = '${person.id}'`)
  anHourLater()
  const page = await openDashboard()
  expect(page.status).toBe(307)
  expect(page.headers.get('set-cookie')).toContain('Max-Age=0')
  expect(await currentAccount()).toBeNull()
  expect([...browser.cookies.keys()].filter((name) => name.startsWith('sb-'))).toEqual([])
})
