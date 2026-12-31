import { afterEach, expect, test, vi } from 'vitest'

const env = vi.hoisted(() => ({
  EMAIL_FROM: 'KEC IT Club <hello@example.com>',
  EMAIL_REPLY_TO: undefined as string | undefined,
}))
vi.mock('../env', () => ({ env }))
const { replyTo, topicOf } = await import('./reply-to')
const { resend } = await import('./provider')

afterEach(() => void vi.unstubAllGlobals())

const mail = { key: 'a/1', to: 'a@example.com', subject: 'Hi', html: '<p>Hi</p>', text: 'Hi' }
async function sentBody(kind: string) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({ id: 'one' }))
  vi.stubGlobal('fetch', fetch)
  await resend({ apiKey: 'made up' })({ ...mail, kind }, 1_000)
  return JSON.parse(String(fetch.mock.calls[0]?.[1]?.body)) as Record<string, unknown>
}

test('each kind of email has its own tag for the answers', async () => {
  env.EMAIL_REPLY_TO = 'the.club@example.com'
  expect(replyTo(topicOf('join_answer'))).toBe('the.club+website-joining@example.com')
  expect(replyTo(topicOf('message_reply'))).toBe('the.club+website-messages@example.com')
  expect(replyTo(topicOf('certificate'))).toBe('the.club+website-certificates@example.com')
  expect(replyTo(topicOf('account'))).toBe('the.club+website-staff@example.com')
  expect(replyTo(topicOf('seat'))).toBe('the.club+website-events@example.com')
  expect((await sentBody('reminder')).reply_to).toBe('the.club+website-events@example.com')
})

test('without the setting nothing is added', async () => {
  env.EMAIL_REPLY_TO = undefined
  expect(await sentBody('reminder')).not.toHaveProperty('reply_to')
})
