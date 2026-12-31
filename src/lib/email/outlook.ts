import 'server-only'
import { createHash } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { env } from '../env'
import { isUnreachable, textIn, valueIn } from './answer'
import { mimeMessage, plainAddress, sender } from './mime'
import type { Delivery, Provider } from './provider'
import { replyTo, topicOf } from './reply-to'

type Login = { token: string; until: number }

/**
 * One email through the club's Outlook, with Microsoft Graph. It knows no keys, so nobody may
 * repeat an unclear answer. "Sent" means that Microsoft took it, not that it arrived.
 */
export function outlook({
  user,
  tenant,
  clientId,
  clientSecret,
  loginUrl = 'https://login.microsoftonline.com',
  graphUrl = 'https://graph.microsoft.com',
}: {
  user: string
  tenant: string
  clientId: string
  clientSecret: string
  loginUrl?: string
  graphUrl?: string
}): Provider {
  let login: Login | undefined

  async function logIn(signal: AbortSignal): Promise<Login | Delivery> {
    if (login && login.until > Date.now()) return login
    try {
      const response = await fetch(`${loginUrl}/${tenant}/oauth2/v2.0/token`, {
        method: 'POST',
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: clientId,
          client_secret: clientSecret,
          scope: 'https://graph.microsoft.com/.default',
        }),
        redirect: 'error',
        signal,
      })
      const answer: unknown = await response.json().catch(() => null)
      const token = textIn(answer, 'access_token')
      if (response.ok && token) {
        const seconds = Number(valueIn(answer, 'expires_in')) || 0
        login = { token, until: Date.now() + (seconds - 300) * 1000 }
        return login
      }
      const { status } = response
      const [code] = [valueIn(answer, 'error_codes')].flat()
      const note = `The login of Microsoft answered ${status} ${Number(code) ? `AADSTS${Number(code)}` : ''}`
      const isOurs = status >= 400 && status < 500 && status !== 429
      return { state: isOurs ? 'no_access' : 'busy', note: note.trim() }
    } catch {
      return { state: 'busy', note: 'The login of Microsoft could not be reached.' }
    }
  }

  return async (
    { key, kind, to, subject, html, text, attachments },
    limitMs,
  ): Promise<Delivery> => {
    if (!plainAddress(to))
      return { state: 'refused', note: 'Outlook cannot write to this address.' }
    const end = Date.now() + limitMs
    const signal = AbortSignal.timeout(limitMs)
    const hash = createHash('sha256').update(key).digest('hex').slice(0, 32)
    const { name } = sender(env.EMAIL_FROM)
    const message = mimeMessage({
      from: `${name} <${user}>`,
      to,
      replyTo: replyTo(topicOf(kind)),
      id: `${hash}@${user.split('@')[1]}`,
      at: new Date(),
      subject,
      html,
      text,
      attachments,
    })
    const body = Buffer.from(message).toString('base64')

    for (let isFirst = true; ; isFirst = false) {
      const access = await logIn(signal)
      if ('state' in access) return access
      try {
        const response = await fetch(
          `${graphUrl}/v1.0/users/${encodeURIComponent(user)}/sendMail`,
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${access.token}`, 'Content-Type': 'text/plain' },
            body,
            redirect: 'error',
            signal,
          },
        )
        const { status } = response
        if (status === 202) return { state: 'sent', id: hash }

        const answer: unknown = await response.json().catch(() => null)
        const code = /^\w{1,60}$/.exec(textIn(valueIn(answer, 'error'), 'code'))?.[0] ?? ''
        const note = `Outlook answered ${status} ${code}`.trim()
        if (status === 401) login = undefined
        // Both say clearly that nothing was sent, so one more try is safe.
        if (isFirst && status === 401) continue
        if (isFirst && status === 429) {
          const pause = (Number(response.headers.get('retry-after')) || 1) * 1000
          if (Date.now() + pause < end - limitMs / 2) {
            await wait(pause)
            continue
          }
        }
        if (/^Error\w*(MessageLimit|QuotaExceeded)/.test(code)) return { state: 'full', note }
        if (status === 429) return { state: 'busy', note }
        if (status === 401 || status === 403 || status === 404) return { state: 'no_access', note }
        if (status === 400 || status === 413) return { state: 'refused', note }
        return { state: 'unclear', note }
      } catch (error) {
        return isUnreachable(error)
          ? { state: 'busy', note: 'Outlook could not be reached.' }
          : { state: 'unclear', note: 'Outlook did not answer in time.' }
      }
    }
  }
}
