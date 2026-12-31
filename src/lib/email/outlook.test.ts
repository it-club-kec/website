import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { startFakeOutlook } from '../../../tests/support/fake-outlook'

vi.mock('../env', () => ({ env: { EMAIL_FROM: 'KEC IT Club <hello@example.com>' } }))
const { outlook } = await import('./outlook')

let service: Awaited<ReturnType<typeof startFakeOutlook>>
beforeEach(async () => void (service = await startFakeOutlook()))
afterEach(() => service.stop())

const mail = {
  key: 'seat/1/1',
  kind: 'seat',
  to: 'test.person@example.com',
  subject: 'You’re in: नेपाली',
  html: '<p>Hello</p>',
  text: 'Hello',
}
const provider = (url = service.url) =>
  outlook({
    user: 'club@example.com',
    tenant: 'college.example.com',
    clientId: 'made-up-app',
    clientSecret: 'made-up-secret',
    loginUrl: url,
    graphUrl: url,
  })

test('sends from the mailbox of the club, with the file, and logs in once for many', async () => {
  const send = provider()
  const attachments = [
    { name: 'certificate.pdf', type: 'application/pdf', content: Buffer.from('%PDF made up') },
  ]
  expect(await send({ ...mail, attachments }, 2_000)).toMatchObject({ state: 'sent' })
  expect(await send(mail, 2_000)).toMatchObject({ state: 'sent' })
  expect(service.logins).toHaveLength(1)
  expect(Object.fromEntries(service.logins[0]!)).toEqual({
    grant_type: 'client_credentials',
    client_id: 'made-up-app',
    client_secret: 'made-up-secret',
    scope: 'https://graph.microsoft.com/.default',
  })
  expect(service.requests[0]).toMatchObject({
    path: '/v1.0/users/club%40example.com/sendMail',
    token: 'Bearer token-1',
    type: 'text/plain',
  })
  const [raw = ''] = service.arrived
  expect(raw).toContain('From: KEC IT Club <club@example.com>\r\nTo: <test.person@example.com>')
  expect(raw).toContain(Buffer.from('%PDF made up').toString('base64'))
  expect(raw).toContain(Buffer.from(mail.html).toString('base64'))
})

test('logs in again before the login ends', async () => {
  service.lifetime = 200
  const send = provider()
  await send(mail, 2_000)
  await send(mail, 2_000)
  expect(service.logins).toHaveLength(2)
})

test.each([
  ['is over its limit', 'full'],
  ['does not know the person', 'refused'],
  ['has no right to send', 'no_access'],
  ['has no such mailbox', 'no_access'],
  ['takes it and answers 500', 'unclear'],
  ['takes it and dies', 'unclear'],
  ['takes it and never answers', 'unclear'],
  ['login says no', 'no_access'],
  ['login is down', 'busy'],
] as const)('when Outlook %s the answer is "%s", without a repeat', async (behaviour, state) => {
  service.retryAfter = 60
  service.next = [behaviour]
  const answer = await provider()(mail, 400)
  expect(answer.state).toBe(state)
  expect(service.requests.length).toBeLessThanOrEqual(1)
  expect(JSON.stringify(answer)).not.toMatch(/test\.person|made-up|token-/)
})

test('an old secret is easy to recognize', async () => {
  service.next = ['login says no']
  expect(await provider()(mail, 2_000)).toMatchObject({
    note: expect.stringMatching(/AADSTS7000222$/),
  })
})

test('a login that Microsoft forgot is made new, once', async () => {
  const send = provider()
  service.next = ['forgot our login']
  expect(await send(mail, 2_000)).toMatchObject({ state: 'sent' })
  expect(service.requests.map(({ token }) => token)).toEqual(['Bearer token-1', 'Bearer token-2'])
  service.next = ['forgot our login', 'forgot our login']
  expect(await send(mail, 2_000)).toMatchObject({ state: 'no_access' })
  expect(service.arrived).toHaveLength(1)
})

test('waits for a busy Outlook when there is time, and else says so', async () => {
  service.next = ['is busy']
  expect(await provider()(mail, 4_000)).toMatchObject({ state: 'sent' })
  service.next = ['is busy']
  expect(await provider()(mail, 1_000)).toMatchObject({ state: 'busy' })
  expect(service.arrived).toHaveLength(1)
})

test('nobody there, and an address that is two, send nothing', async () => {
  const send = provider()
  expect(await send({ ...mail, to: 'a@example.com, b@example.com' }, 400)).toMatchObject({
    state: 'refused',
  })
  service.stop()
  expect(await send(mail, 400)).toMatchObject({ state: 'busy' })
  expect(service.arrived).toHaveLength(0)
})
