import 'server-only'
import { randomBytes } from 'node:crypto'
import { designs, type DesignKey } from '@/lib/certificates/designs'
import { fillWords } from '@/lib/certificates/words'
import { certificateReady } from '@/lib/email/templates'
import { certificateLink } from '@/lib/links'
import { formatDay } from '@/lib/time'

type Group = { title: string; date: string; design: DesignKey; subject: string; message: string }
type Person = { id: string; version: number; name: string; email: string | null }

/** A new email in Gmail or Outlook with everything filled in. They let no page add the file by itself. */
export function mailLinks(group: Group, { id, version, name, email }: Person) {
  const person = { name, number: id }
  const to = email ?? ''
  const subject = fillWords(group.subject, person)
  const body = [
    `Hi ${name},`,
    fillWords(group.message, person),
    `Open it here:\n${certificateLink({ id, version })}`,
    'KEC IT Club',
  ].join('\n\n')
  const gmail = new URLSearchParams({ view: 'cm', fs: '1', to, su: subject, body })
  // Outlook shows a plus instead of a space.
  const outlook = new URLSearchParams({ to, subject, body }).toString().replaceAll('+', '%20')
  return {
    gmail: `https://mail.google.com/mail/?${gmail}`,
    outlook: `https://outlook.office.com/mail/deeplink/compose?${outlook}`,
  }
}

const lines = (data: Buffer) => data.toString('base64').replace(/.{76}/g, '$&\r\n')
const words = (text: string) => `=?UTF-8?B?${Buffer.from(text).toString('base64')}?=`
/** A mail program splits a long title itself, but never inside a letter. */
const title = (text: string) => (text.match(/[^]{1,12}/gu) ?? []).map(words).join('\r\n ')

/** A file that Outlook, Thunderbird and Apple Mail open as a new email, with the PDF inside. */
export function draftWith(group: Group, person: Person, pdf: Buffer) {
  const { id, version, name, email } = person
  const blanks = { name, number: id }
  const { subject, html, text } = certificateReady({
    name,
    kind: designs[group.design].heading,
    event: `${group.title}, ${formatDay(`${group.date}T12:00:00Z`)}`,
    number: id,
    link: certificateLink({ id, version }),
    subject: fillWords(group.subject, blanks),
    message: fillWords(group.message, blanks),
  })
  const [outer, inner] = [randomBytes(12).toString('hex'), randomBytes(12).toString('hex')]
  const part = (border: string, head: string[], data: Buffer) =>
    [`--${border}`, ...head, 'Content-Transfer-Encoding: base64', '', lines(data)].join('\r\n')
  return [
    'X-Unsent: 1',
    // An address in the database holds no space and no line break.
    ...(email ? [`To: ${email}`] : []),
    `Subject: ${title(subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${outer}"`,
    '',
    `--${outer}`,
    `Content-Type: multipart/alternative; boundary="${inner}"`,
    '',
    part(inner, ['Content-Type: text/plain; charset=utf-8'], Buffer.from(text)),
    part(inner, ['Content-Type: text/html; charset=utf-8'], Buffer.from(html)),
    `--${inner}--`,
    part(
      outer,
      [
        `Content-Type: application/pdf; name="certificate-${id}.pdf"`,
        `Content-Disposition: attachment; filename="certificate-${id}.pdf"`,
      ],
      pdf,
    ),
    `--${outer}--`,
    '',
  ].join('\r\n')
}
