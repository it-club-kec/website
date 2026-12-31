import { formatDay } from '@/lib/time'

/** The emails of today, and how many letters to many people already wait in front. */
export type MailDay = { used: number; bulk: number; ahead: number }
type Limits = { all: number; keptForAccounts: number; bulk: number }

const dayMs = 86_400_000

/** On which day the last one goes out, when `more` new ones join the end of the line. 0 is today. */
export function daysUntilSent({ used, bulk, ahead }: MailDay, limits: Limits, more = 0) {
  const room = Math.max(0, Math.min(limits.bulk - bulk, limits.all - limits.keptForAccounts - used))
  return Math.ceil(Math.max(0, ahead + more - room) / limits.bulk)
}

/** The day of the email service starts at 05:45 in Nepal, so "tomorrow" is tomorrow morning. */
export const dayWords = (days: number, now: number) =>
  days === 0
    ? 'today'
    : days === 1
      ? 'tomorrow morning'
      : `on ${formatDay(new Date(now + days * dayMs).toISOString())}`
