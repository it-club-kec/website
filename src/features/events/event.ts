import type { Block } from '@/lib/blocks'
import type { Picture } from '@/lib/picture'
import { formatDay } from '@/lib/time'

export const eventKinds = {
  workshop: 'Workshop',
  talk: 'Talk',
  hackathon: 'Hackathon',
  ctf: 'CTF',
  games: 'Games',
  festival: 'Festival',
  other: 'Event',
} as const
export type EventKind = keyof typeof eventKinds

export type EventSummary = {
  slug: string
  title: string
  kind: EventKind
  summary: string
  place: string
  startsAt: string
  endsAt: string
  cover: Picture
  registration: Registration
  /** It stays on the site, so people who look for it read why. */
  cancelled?: { reason: string }
}

export type Registration = {
  way: 'form' | 'google' | 'none'
  googleFormUrl: string | null
  opensAt: string | null
  closesAt: string | null
  closedByHand: boolean
  seatLimit: number | null
  seatsTaken: number
  waitingList: boolean
}

export type EventDetails = EventSummary & {
  blocks: Block[]
  schedule: { startsAt: string; title: string; details: string; isBreak: boolean }[]
}

export type RegistrationState =
  'none' | 'opens-later' | 'open' | 'closes-soon' | 'full' | 'closed' | 'over'

const soon = 24 * 60 * 60 * 1000

type Timed = Pick<EventSummary, 'startsAt' | 'endsAt' | 'registration'>

/** Without a closing time, or with a late one, sign-up closes when the event starts. */
export const signUpCloses = ({ startsAt, registration: { closesAt } }: Timed) =>
  Math.min(Date.parse(startsAt), closesAt ? Date.parse(closesAt) : Infinity)

/** What to show at this moment. The database decides again when someone presses the button. */
export function registrationState(event: Timed, now: number): RegistrationState {
  const { way, opensAt, closedByHand, seatLimit, seatsTaken } = event.registration
  if (now >= Date.parse(event.endsAt)) return 'over'
  if (way === 'none') return 'none'
  const closes = signUpCloses(event)
  if (closedByHand || now >= closes) return 'closed'
  if (opensAt && now < Date.parse(opensAt)) return 'opens-later'
  if (seatLimit !== null && seatsTaken >= seatLimit) return 'full'
  return closes - now <= soon ? 'closes-soon' : 'open'
}

/** The moments when the clock alone changes the answer of `registrationState`. */
export function registrationChanges(event: Timed) {
  const { opensAt } = event.registration
  const closes = signUpCloses(event)
  return [
    ...(opensAt ? [Date.parse(opensAt)] : []),
    closes - soon,
    closes,
    Date.parse(event.endsAt),
  ]
}

/** For search engines. The same event comes back every year, and only the day tells them apart. */
export const eventTitle = ({ title, startsAt }: Pick<EventSummary, 'title' | 'startsAt'>) =>
  `${title}, ${formatDay(startsAt)}`

export function eventDescription(event: EventSummary) {
  const { summary, kind, place, startsAt, cancelled } = event
  const facts = `${eventKinds[kind]} of KEC IT Club on ${formatDay(startsAt)}${place && `, ${place}`}.`
  return [cancelled && 'Cancelled.', summary, facts].filter(Boolean).join(' ')
}
