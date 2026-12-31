import type { BadgeTone } from '@/components/badge'

export type EmailState =
  'sent' | 'waiting' | 'tomorrow' | 'bounced' | 'failed' | 'unknown' | 'blocked'

export type EventPerson = {
  id: number
  name: string
  email: string
  state: 'seat' | 'waiting' | 'cancelled'
  isHere: boolean
}

/** `letter` is the number of what staff wrote. */
export type SentEmail = {
  person: number
  kind: string
  letter: number | null
  state: EmailState
  changed_at: string
}

/** In this order, the worst one first. `count` is for a line such as "3 sent, 1 came back". */
export const emailStates: Record<EmailState, { label: string; tone: BadgeTone; count: string }> = {
  bounced: { label: 'Came back', tone: 'danger', count: 'came back' },
  blocked: { label: 'Blocked', tone: 'danger', count: 'blocked' },
  failed: { label: 'Not sent', tone: 'danger', count: 'not sent' },
  unknown: { label: 'Not sure', tone: 'warning', count: 'not sure' },
  tomorrow: { label: 'Goes out tomorrow', tone: 'warning', count: 'waiting for tomorrow' },
  waiting: { label: 'On its way', tone: 'neutral', count: 'on the way' },
  sent: { label: 'Sent', tone: 'success', count: 'sent' },
}
const order = Object.keys(emailStates) as EmailState[]

/** One word for all emails of a person: the worst news. */
export const worst = (states: EmailState[]) => order.find((state) => states.includes(state))

/** "38 sent, 2 waiting for tomorrow" */
export const countStates = (states: EmailState[]) =>
  order
    .toReversed()
    .map((state) => [states.filter((one) => one === state).length, emailStates[state].count])
    .filter(([count]) => count)
    .map((words) => words.join(' '))
    .join(', ')
