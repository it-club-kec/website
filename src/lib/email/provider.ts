import 'server-only'
import { env } from '../env'
import { logProblem } from '../log'
import { isUnreachable, textIn } from './answer'
import { gmail } from './gmail'
import { clubMailbox } from './mailbox'
import { outlook } from './outlook'
import { replyTo, topicOf } from './reply-to'

export type Mail = {
  key: string
  kind: string
  to: string
  subject: string
  html: string
  text: string
  attachments?: Attachment[]
  headers?: Record<string, string>
}
export type Attachment = { name: string; type: string; content: Buffer }

export type Delivery =
  | { state: 'sent'; id: string }
  /** The service said no, and will say no again. */
  | { state: 'refused'; note: string }
  /** The service did not take it, but may in a minute. */
  | { state: 'busy'; note: string }
  /** The service does not accept our key or our domain. So every email has this problem. */
  | { state: 'no_access'; note: string }
  /** The daily or monthly amount of the service is used up. */
  | { state: 'full'; note: string }
  /** It may have been sent. Only a repeat with the same key is safe. */
  | { state: 'unclear'; note: string }

export type Provider = (mail: Mail, limitMs: number) => Promise<Delivery>

export function resend({
  apiKey,
  url = 'https://api.resend.com/emails',
}: {
  apiKey: string
  url?: string
}): Provider {
  return async ({ key, kind, to, subject, html, text, attachments, headers }, limitMs) => {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': key,
        },
        body: JSON.stringify({
          from: env.EMAIL_FROM,
          to: [to],
          reply_to: replyTo(topicOf(kind)),
          subject,
          html,
          text,
          headers,
          ...(attachments && {
            attachments: attachments.map(({ name, type, content }) => ({
              filename: name,
              content_type: type,
              content: content.toString('base64'),
            })),
          }),
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(limitMs),
      })
      const answer: unknown = await response.json().catch(() => null)
      const id = textIn(answer, 'id')
      if (response.ok && id) return { state: 'sent', id }

      const { status } = response
      const name = /^[a-z_]{1,60}$/.exec(textIn(answer, 'name'))?.[0] ?? ''
      const note = `Resend answered ${status} ${name}`.trim()
      if (/^(daily|monthly)_quota_exceeded$/.test(name)) return { state: 'full', note }
      if (status === 429) return { state: 'busy', note }
      const isKeyWrong = status === 400 && /api key/i.test(textIn(answer, 'message'))
      if (status === 401 || status === 403 || isKeyWrong) return { state: 'no_access', note }
      // 409 means this key is being used right now, or was used with other words.
      if (response.ok || status >= 500 || status === 409) return { state: 'unclear', note }
      return { state: 'refused', note }
    } catch (error) {
      if (isUnreachable(error)) {
        return { state: 'busy', note: 'Resend could not be reached.' }
      }
      return { state: 'unclear', note: 'Resend did not answer in time.' }
    }
  }
}

const mailpit = `${env.MAILPIT_URL ?? 'http://127.0.0.1:55324'}/api/v1/send`

async function showInMailpit({ kind, to, subject, html, text, attachments = [], headers }: Mail) {
  const [, name = '', from = env.EMAIL_FROM] = /^(.*?)\s*<(.+)>$/.exec(env.EMAIL_FROM) ?? []
  const answers = replyTo(topicOf(kind))
  try {
    await fetch(mailpit, {
      method: 'POST',
      body: JSON.stringify({
        From: { Name: name, Email: from },
        To: [{ Email: to }],
        ReplyTo: answers && [{ Email: answers }],
        Subject: subject,
        HTML: html,
        Text: text,
        Headers: headers,
        Attachments: attachments.map(({ name, type, content }) => ({
          Filename: name,
          ContentType: type,
          Content: content.toString('base64'),
        })),
      }),
      signal: AbortSignal.timeout(2_000),
    })
  } catch {
    logProblem('email.mailpit', { reason: 'not running' })
  }
}

/** What the `log` provider "sent", for tests. It sends each key once, like the real service. */
export const loggedMail: Mail[] = []

const log: Provider = async (mail) => {
  const id = `log-${mail.key}`
  if (loggedMail.some(({ key }) => key === mail.key)) return { state: 'sent', id }
  loggedMail.push(mail)
  if (loggedMail.length > 200) loggedMail.shift()
  console.warn(
    JSON.stringify({ level: 'info', action: 'email.log', kind: mail.kind, key: mail.key }),
  )
  if (env.NODE_ENV === 'development' || env.MAILPIT_URL) await showInMailpit(mail)
  return { state: 'sent', id }
}

export const deliver: Provider =
  env.EMAIL_PROVIDER === 'resend' ? resend({ apiKey: env.RESEND_API_KEY ?? '' }) : log

const mailbox = () =>
  clubMailbox() === 'Outlook'
    ? outlook({
        user: env.OUTLOOK_USER ?? '',
        tenant: env.OUTLOOK_TENANT_ID ?? '',
        clientId: env.OUTLOOK_CLIENT_ID ?? '',
        clientSecret: env.OUTLOOK_CLIENT_SECRET ?? '',
      })
    : gmail({ user: env.GMAIL_USER ?? '', password: env.GMAIL_APP_PASSWORD ?? '' })

/** Like `deliver`, it sends nothing real unless this server may send real emails. */
export const deliverFromMailbox: Provider = env.EMAIL_PROVIDER === 'resend' ? mailbox() : log
