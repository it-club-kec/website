import { randomUUID } from 'node:crypto'
import type { EmailContent } from './letter'
import type { Attachment } from './provider'

type Message = EmailContent & {
  from: string
  to: string
  replyTo?: string
  id: string
  at: Date
  attachments?: Attachment[]
  /** Outlook opens the file as an email that is not sent yet. */
  isDraft?: boolean
}

/** One address and nothing that could start a new header or a second address. */
export const plainAddress = (address: string) =>
  /^[^\s@<>(),;:"\\\p{Cc}]+@[a-z0-9.-]+$/iu.test(address) && /^[\x21-\x7e]+$/.test(address)

/** RFC 2047: other letters than ASCII, at most 75 on a line. No letter is cut in two. */
export function headerWords(words: string) {
  const line = words.replace(/[\p{Cc}\u2028\u2029]+/gu, ' ').trim()
  if (/^[\x20-\x7e]*$/.test(line) && line.length < 60 && !line.includes('=?')) return line
  const pieces = ['']
  for (const letter of line) {
    const last = pieces.length - 1
    if (Buffer.byteLength(pieces[last] + letter) > 42) pieces.push(letter)
    else pieces[last] += letter
  }
  return pieces.map((piece) => `=?UTF-8?B?${Buffer.from(piece).toString('base64')}?=`).join('\r\n ')
}

/** "KEC IT Club <hello@example.com>" in its two parts. */
export function sender(from: string) {
  const [, name = '', address = from] = /^(.*?)\s*<(.+)>$/.exec(from) ?? []
  return { name, address }
}
const quoted = (name: string) =>
  /^[a-z0-9 ]*$/i.test(name)
    ? name
    : name.startsWith('=?')
      ? name
      : `"${name.replace(/["\\]/g, '')}"`

const lines = (content: string | Buffer) =>
  (
    Buffer.from(content)
      .toString('base64')
      .match(/.{1,76}/g) ?? []
  ).join('\r\n')

/** The whole email as text, RFC 5322. Everything is base64, so no line is too long and none is a single dot. */
export function mimeMessage(message: Message) {
  const { from, to, replyTo, id, at, subject, html, text, attachments = [], isDraft } = message
  const { name, address } = sender(from)
  if (![to, address, replyTo ?? to].every(plainAddress))
    throw new Error('This is not one plain address.')
  const part = (type: string, content: string | Buffer, more: string[] = []) =>
    [
      `Content-Type: ${type}`,
      'Content-Transfer-Encoding: base64',
      ...more,
      '',
      lines(content),
    ].join('\r\n')
  const group = (type: string, parts: string[]) => {
    const edge = `part-${randomUUID()}`
    return [
      `Content-Type: multipart/${type};\r\n boundary="${edge}"`,
      '',
      ...parts.map((words) => `--${edge}\r\n${words}`),
      `--${edge}--`,
    ].join('\r\n')
  }
  const words = group('alternative', [
    part('text/plain; charset=utf-8', text),
    part('text/html; charset=utf-8', html),
  ])
  const files = attachments.map(({ name: file, type, content }) => {
    const plain = file.replace(/[^\w.-]+/g, '-')
    return part(type, content, [`Content-Disposition: attachment; filename="${plain}"`])
  })
  return [
    ...(isDraft ? ['X-Unsent: 1'] : [`Date: ${at.toUTCString().replace('GMT', '+0000')}`]),
    `From: ${name ? `${quoted(headerWords(name))} ` : ''}<${address}>`,
    `To: <${to}>`,
    ...(replyTo ? [`Reply-To: <${replyTo}>`] : []),
    `Subject: ${headerWords(subject)}`,
    ...(isDraft ? [] : [`Message-ID: <${id}>`]),
    'MIME-Version: 1.0',
    files.length ? group('mixed', [words, ...files]) : words,
    '',
  ].join('\r\n')
}
