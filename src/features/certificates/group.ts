import type { BadgeTone } from '@/components/badge'
import type { EventKind } from '@/features/events/event'
import type { DesignKey } from '@/lib/certificates/designs'
import { amount } from '@/lib/time'

export const kinds = {
  event: 'An event',
  contribution: 'Open source',
  other: 'Something else',
} as const
export type Kind = keyof typeof kinds

/** What happened to one certificate, in the words of the database. */
export type Status =
  | 'draft'
  | 'cancelled'
  | 'not_sent'
  | 'no_email'
  | 'waiting'
  | 'tomorrow'
  | 'sent'
  | 'delivered'
  | 'slow'
  | 'by_hand'
  | 'no_address'
  | 'mailbox_full'
  | 'spam'
  | 'failed'
  | 'unknown'

export const statusWords: Record<Status, string> = {
  draft: 'Not made yet',
  cancelled: 'Cancelled',
  not_sent: 'Not sent yet',
  no_email: 'No email',
  waiting: 'Waiting',
  tomorrow: 'Waiting for tomorrow',
  sent: 'Sent',
  delivered: 'Delivered',
  slow: 'Their mail server is slow',
  by_hand: 'Sent by hand',
  no_address: 'Wrong address',
  mailbox_full: 'Mailbox full',
  spam: 'Marked as spam',
  failed: 'Could not be sent',
  unknown: 'Maybe arrived',
}

/** A person has to do something about these. The sentence says what. */
export const problemWords: Partial<Record<Status, string>> = {
  no_address: 'This address does not exist. Look for a typing mistake.',
  mailbox_full: 'The mailbox is full. Ask for another address, or try again in a few days.',
  spam: 'They marked an email from us as spam, so we cannot write there. Ask for another address.',
  failed: 'The email could not be sent. Check the address and try again.',
  unknown: 'We do not know if it arrived. Ask the person before you send it again.',
}
export const isProblem = (status: Status) => status in problemWords
export const hasArrived = (status: Status) =>
  ['sent', 'delivered', 'slow', 'by_hand'].includes(status)
export const isWaiting = (status: Status) => status === 'waiting' || status === 'tomorrow'

export type BatchState = 'draft' | 'approved' | 'made' | 'sending' | 'done'

export type Group = {
  id: number
  kind: Kind
  label: string
  event: { id: number; slug: string; kind: EventKind } | null
  title: string
  from: string | null
  date: string
  projectUrl: string | null
  design: DesignKey
  state: BatchState
  people: number
  ready: number
  sent: number
  waiting: number
  problems: number
}

export type Person = {
  id: number
  number: string
  name: string
  email: string | null
  version: number
  /** They checked in at the event. */
  came: boolean
  status: Status
  statusAt: string | null
  nextAt: string | null
  /** Letters of the name that our fonts do not have. */
  missing: string[]
}

export function badgeOf(group: Group): { label: string; tone: BadgeTone } {
  const { state, problems, ready, sent, waiting } = group
  if (problems > 0) return { label: amount(problems, 'problem'), tone: 'warning' }
  if (state === 'draft') return { label: 'Draft', tone: 'neutral' }
  if (state === 'approved') return { label: 'Being made', tone: 'info' }
  if (waiting > 0) return { label: 'Sending', tone: 'info' }
  if (sent > 0 && sent >= ready) return { label: 'Done', tone: 'success' }
  return { label: 'Ready', tone: 'info' }
}

export const progressOf = ({ state, people, sent }: Group) =>
  state === 'draft' || state === 'approved' || sent === 0
    ? 'Not sent yet'
    : `${sent} of ${people} sent`

export const isDraft = ({ state }: Pick<Group, 'state'>) =>
  state === 'draft' || state === 'approved'

/** "Took part, 24 people" */
export const groupLine = ({ label, kind, people }: Group) =>
  [label || (kind === 'contribution' ? 'Open source' : ''), amount(people, 'person', 'people')]
    .filter(Boolean)
    .join(', ')

/** The chips above the list. Only the kinds that are there get one. */
export const chips = {
  workshop: { label: 'Workshops', has: (g: Group) => g.event?.kind === 'workshop' },
  hackathon: { label: 'Hackathons', has: (g: Group) => g.event?.kind === 'hackathon' },
  ctf: { label: 'CTF', has: (g: Group) => g.event?.kind === 'ctf' },
  games: { label: 'Games', has: (g: Group) => g.event?.kind === 'games' },
  contribution: { label: 'Open source', has: (g: Group) => g.kind === 'contribution' },
  other: {
    label: 'Other',
    has: (g: Group) =>
      g.kind !== 'contribution' &&
      !['workshop', 'hackathon', 'ctf', 'games'].includes(g.event?.kind ?? ''),
  },
} as const
export type Chip = keyof typeof chips

/** Newest first, as the database gives them: [["February 2027", [...]], ...] */
export function byMonth(groups: Group[]) {
  const months = new Map<string, Group[]>()
  for (const group of groups) {
    const month = new Intl.DateTimeFormat('en-GB', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(group.date))
    months.set(month, [...(months.get(month) ?? []), group])
  }
  return [...months]
}

/** So many certificates one search shows. */
export const mostFound = 50

/** The finished PDF holds signatures. */
export const onlyAdmins = 'Only an admin can change it now, because the PDF holds signatures.'
