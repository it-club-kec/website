import 'server-only'
import { AsyncLocalStorage } from 'node:async_hooks'
import { createHash } from 'node:crypto'
import { adminDb } from '../db/admin'
import { must } from '../db/must'
import { logProblem } from '../log'
import type { EmailContent } from './letter'
import { type Attachment, deliver, deliverFromMailbox, type Mail } from './provider'

/** The same words that the database function jobs_finish understands. Notes never hold personal data. */
export type Outcome = {
  result: 'done' | 'retry' | 'failed' | 'unknown' | 'quota' | 'later' | 'soon'
  note?: string
  /** No email can go out until somebody fixes this, so it is logged once and not for each email. */
  isForAll?: true
}

/** Resend's free plan. A few stay free, so staff can still log in after a busy day. */
export const dailyEmails = { all: 100, keptForAccounts: 5, bulk: 70 }
export const monthlyEmails = { all: 3000, keptForAccounts: 100 }
/** Google stops a mailbox at 500 in 24 hours, Microsoft later. The rest is for people who write from it. */
export const mailboxEmails = 400

/** Somebody pressed "Send the rest". Only the worker sets this, for one job. The database says `gmail` for Outlook too. */
export const sendingWay = new AsyncLocalStorage<'resend' | 'gmail'>()

type Settled = 'sent' | 'failed' | 'unknown' | 'not_taken'
const settle = async (key: string, state: Settled, id?: string) =>
  must(await adminDb.rpc('email_settle', { p_key: key, p_state: state, p_provider_id: id }))

/** The only way to send an email to one person. `key` names one email forever, so a repeat never arrives twice. */
export async function sendEmail({
  key,
  kind,
  to,
  content,
  group = 'normal',
  lastTry = false,
  limitMs = 10_000,
  attachments,
  headers,
}: {
  key: string
  kind: string
  to: string
  content: EmailContent
  group?: 'account' | 'normal' | 'bulk'
  lastTry?: boolean
  limitMs?: number
  attachments?: Attachment[]
  headers?: Record<string, string>
}): Promise<Outcome> {
  const { subject, html, text } = content
  const hash = createHash('sha256').update(JSON.stringify([to, subject, html, text]))
  for (const { name, content } of attachments ?? []) hash.update(name).update(content)
  const { all, keptForAccounts, bulk } = dailyEmails
  const isAccount = group === 'account'
  // Somebody waits for a login email. It never takes a way that has no automatic repeat.
  const way = isAccount ? 'resend' : (sendingWay.getStore() ?? 'resend')
  const answer = must(
    await adminDb.rpc('email_begin', {
      p_key: key,
      p_kind: kind,
      p_address: to,
      p_content_hash: hash.digest('hex'),
      p_bulk: group === 'bulk',
      p_daily: way === 'gmail' ? mailboxEmails : isAccount ? all : all - keptForAccounts,
      p_bulk_daily: bulk,
      p_monthly: monthlyEmails.all - (isAccount ? 0 : monthlyEmails.keptForAccounts),
      p_way: way,
    }),
  )
  if (answer === 'already_sent') return { result: 'done' }
  if (answer === 'suppressed') {
    logProblem('email.blocked', { kind, key })
    return { result: 'done', note: 'This address is blocked.' }
  }
  if (answer === 'off') return { result: 'later', note: 'Emails are switched off.' }
  if (answer === 'quota') return { result: 'quota', note: 'The daily limit is used up.' }
  if (answer === 'unknown') {
    return { result: 'unknown', note: 'It may have arrived. Too much time passed to try again.' }
  }
  if (answer === 'content_changed') {
    await settle(key, 'unknown')
    return { result: 'unknown', note: 'It may have arrived, and its words changed since then.' }
  }

  const mail = { key, kind, to, subject, html, text, attachments, headers }
  if (way === 'gmail') return fromMailbox(mail, limitMs)
  const delivery = await deliver(mail, limitMs)
  if (delivery.state === 'sent') {
    await settle(key, 'sent', delivery.id)
    return { result: 'done' }
  }
  const { state, note } = delivery
  const mayHaveArrived = async (): Promise<Outcome> => {
    await settle(key, 'unknown')
    return { result: 'unknown', note: `${note} It may have arrived.` }
  }
  // Not settled: the next try uses the same key, so the service itself stops a double.
  if (state === 'unclear') return lastTry ? mayHaveArrived() : { result: 'retry', note }

  // A clear "no". Only the first try can say "nothing arrived". After an unclear one, it is about this try alone.
  const isFirst = answer === 'send'
  await settle(key, isFirst ? 'failed' : 'not_taken')
  if (state === 'no_access') return { result: 'later', note, isForAll: true }
  if (state === 'full') return { result: 'quota', note }
  if (isFirst) return { result: state === 'refused' ? 'failed' : 'retry', note }
  return state === 'refused' || lastTry ? mayHaveArrived() : { result: 'retry', note }
}

/** Never repeated by itself. What the mailbox did not take goes back to the queue of the next day. */
async function fromMailbox(mail: Mail, limitMs: number): Promise<Outcome> {
  const delivery = await deliverFromMailbox(mail, limitMs)
  if (delivery.state === 'sent') {
    await settle(mail.key, 'sent')
    return { result: 'done' }
  }
  const { state, note } = delivery
  if (state === 'unclear') {
    await settle(mail.key, 'unknown')
    return { result: 'unknown', note: `${note} It may have arrived.` }
  }
  await settle(mail.key, 'failed')
  if (state === 'refused') return { result: 'failed', note }
  logProblem('email.mailbox', { state, note })
  return { result: 'quota', note }
}
