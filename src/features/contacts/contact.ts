import type { EventKind } from '@/features/events/event'

export const interests = {
  hackathons: 'Hackathons',
  ctf: 'CTF',
  workshops: 'Workshops',
  games: 'Games',
  everything: 'Everything',
} as const
export type Interest = keyof typeof interests
export const interestOptions = Object.entries(interests).map(([value, label]) => ({ value, label }))

export const filters = {
  all: 'All',
  hackathons: 'Hackathons',
  ctf: 'CTF',
  workshops: 'Workshops',
  games: 'Games',
  kec: 'KEC',
  other: 'Other colleges',
} as const
export type Filter = keyof typeof filters
export const isFilter = (value: unknown): value is Filter =>
  typeof value === 'string' && Object.hasOwn(filters, value)

/** Who most likely wants to hear about an event of this kind. */
export const audienceOf: Record<EventKind, Filter> = {
  workshop: 'workshops',
  talk: 'workshops',
  hackathon: 'hackathons',
  ctf: 'ctf',
  games: 'games',
  festival: 'all',
  other: 'all',
}

/** Somebody who did not say what they like gets everything, so the list says so too. */
export const interestWords = (chosen: string[]) =>
  Object.entries(interests)
    .flatMap(([key, label]) => (chosen.includes(key) ? label : []))
    .join(', ') || interests.everything

export const placeWords = (person: { college: string; class: string }) =>
  [person.college, person.class].filter(Boolean).join(', ')

export const sources = {
  event: 'Ticked the box when they signed up for an event',
  form: 'Ticked the box in a form',
  import: 'Imported from a list',
  hand: 'Added by hand',
} as const
