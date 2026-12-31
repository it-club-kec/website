import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { startFakeSmtp } from '../../../tests/support/fake-smtp'
import { emailDraft, openInGmail } from './by-hand'
import { headerWords, mimeMessage } from './mime'

vi.mock('../env', () => ({
  env: { EMAIL_FROM: 'KEC IT Club <hello@example.com>', EMAIL_REPLY_TO: 'club@example.com' },
}))
const { gmail } = await import('./gmail')

let smtp: Awaited<ReturnType<typeof startFakeSmtp>>
beforeAll(async () => void (smtp = await startFakeSmtp()))
afterAll(() => smtp.stop())

const mail = {
  key: 'seat/1/1',
  kind: 'seat',
  to: 'test.person@example.com',
  subject: 'You’re in: नेपाली event with a very long name that needs two lines',
  html: '<p>Hello</p>',
  text: 'Hello\n.\nThe line above is one dot.',
}
const send = (more = {}, limitMs = 2_000) =>
  gmail({ user: 'club@example.com', password: 'made up', connect: smtp.connect })(
    { ...mail, ...more },
    limitMs,
  )
/** What a mail program would show. */
function read(raw: string) {
  const [head = ''] = raw.split('\r\n\r\n')
  const parts = [...raw.matchAll(/base64\r\n(?:Content-Disposition.*\r\n)?\r\n([\w+/=\r\n]+)/g)]
  return {
    head,
    subject: [...head.matchAll(/=\?UTF-8\?B\?([\w+/=]+)\?=/g)]
      .map(([, words = '']) => Buffer.from(words, 'base64').toString())
      .join(''),
    parts: parts.map(([, words = '']) => Buffer.from(words, 'base64').toString()),
  }
}

test('sends one email from the mailbox of the club, with every letter as it was', async () => {
  expect(await send()).toMatchObject({ state: 'sent' })
  expect(smtp.logins.at(-1)).toBe('\0club@example.com\0made up')
  const { from, to, raw } = smtp.arrived.at(-1) ?? { from: '', to: '', raw: '' }
  expect([from, to]).toEqual(['<club@example.com>', '<test.person@example.com>'])
  const { head, subject, parts } = read(raw)
  expect(subject).toBe(mail.subject)
  expect(parts).toEqual([mail.text, mail.html])
  expect(head).toContain('From: KEC IT Club <club@example.com>')
  expect(head).toContain('Reply-To: <club+website-events@example.com>')
  expect(Math.max(...raw.split('\r\n').map((line) => line.length))).toBeLessThanOrEqual(78)
})

test('a file goes along', async () => {
  const content = Buffer.from('%PDF made up')
  await send({ attachments: [{ name: 'my "certificate".pdf', type: 'application/pdf', content }] })
  const { raw } = smtp.arrived.at(-1) ?? { raw: '' }
  expect(raw).toContain('filename="my-certificate-.pdf"')
  expect(read(raw).parts.at(-1)).toBe('%PDF made up')
})

test.each([
  ['breaks after the letter', 'unclear'],
  ['never answers the letter', 'unclear'],
  ['breaks before the letter', 'busy'],
  ['is busy', 'busy'],
  ['does not know the person', 'refused'],
  ['refuses the password', 'no_access'],
  ['is over its daily limit', 'full'],
] as const)('when Gmail %s the answer is "%s"', async (behaviour, state) => {
  smtp.next = [behaviour]
  const answer = await send({}, 300)
  expect(answer.state).toBe(state)
  expect(JSON.stringify(answer)).not.toMatch(/test\.person|made up/)
})

test('nobody there means that nothing was sent', async () => {
  const empty = await startFakeSmtp()
  const { connect } = empty
  const socket = connect()
  socket.on('error', () => {})
  empty.stop()
  const answer = await gmail({ user: 'a@example.com', password: 'x', connect: () => socket })(
    mail,
    300,
  )
  expect(answer.state).toBe('busy')
})

test('an address or a subject cannot add a header or a second person', async () => {
  const before = smtp.arrived.length
  for (const to of ['a@example.com>\r\nRCPT TO:<b@example.com', 'a@example.com, b@example.com']) {
    expect((await send({ to })).state).toBe('refused')
  }
  expect(smtp.arrived).toHaveLength(before)
  await send({ subject: 'Hello\r\nBcc: b@example.com' })
  expect(smtp.arrived.at(-1)?.raw).not.toMatch(/^Bcc:/m)
  expect(headerWords('=?UTF-8?B?YQ==?=')).not.toBe('=?UTF-8?B?YQ==?=')
})

test('by hand: a filled in Gmail window, and a draft with the file', () => {
  // A cut text could lose its private link, so there is no address at all then.
  expect(openInGmail({ ...mail, text: 'क'.repeat(5_000) })).toBeNull()
  const link = new URL(openInGmail(mail)!)
  expect(link.origin).toBe('https://mail.google.com')
  expect(link.searchParams.get('to')).toBe(mail.to)
  expect(link.searchParams.get('su')).toBe(mail.subject)
  expect(link.searchParams.get('body')).toBe(mail.text)

  const from = '"KEC, IT" <hello@example.com>'
  const draft = emailDraft({ ...mail, from })
  expect(draft).toMatch(/^X-Unsent: 1\r\n/)
  expect(draft).not.toMatch(/^(Date|Message-ID):/m)
  expect(() => mimeMessage({ ...mail, from, to: 'x', id: '1', at: new Date() })).toThrow()
})
