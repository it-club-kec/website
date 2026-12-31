import { nepalDay } from '@/lib/time'
import type { ArenaEvent } from './arena'

type Timed = { startsAt: string; endsAt: string }
type Days = Timed & { arenas: Pick<ArenaEvent, 'arena' | 'startsAt' | 'endsAt'>[] }

export type Stage<Part = Days['arenas'][number]> =
  | { is: 'before'; startsAt: number }
  | { is: 'on'; day: number; now: Part[]; next: Part | null }
  | { is: 'over'; endsAt: number }

export type ArenaStage = 'before' | 'on' | 'over'

export function arenaStage({ startsAt, endsAt }: Timed, now: number): ArenaStage {
  if (now < Date.parse(startsAt)) return 'before'
  return now < Date.parse(endsAt) ? 'on' : 'over'
}

const ends = ({ arenas, ...festival }: Days) => ({
  first: Math.min(...[festival, ...arenas].map(({ startsAt }) => Date.parse(startsAt))),
  last: Math.max(...[festival, ...arenas].map(({ endsAt }) => Date.parse(endsAt))),
})

/** From the first start to the last end, also when an event lies outside the days of the festival. */
export function festivalStage<Part extends Days['arenas'][number]>(
  festival: Timed & { arenas: Part[] },
  now: number,
): Stage<Part> {
  const { first, last } = ends(festival)
  if (now < first) return { is: 'before', startsAt: first }
  if (now >= last) return { is: 'over', endsAt: last }
  const at = (stage: string) => festival.arenas.filter((part) => arenaStage(part, now) === stage)
  const [next = null] = at('before').sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const midnight = (time: number) => Date.parse(nepalDay(time))
  const day = (midnight(now) - midnight(first)) / (24 * 60 * 60 * 1000) + 1
  return { is: 'on', day, now: at('on'), next }
}

/** The moments when the clock alone changes a page of the festival. */
export const festivalMoments = ({ arenas, ...festival }: Days) =>
  [festival, ...arenas].flatMap(({ startsAt, endsAt }) => [
    Date.parse(startsAt),
    Date.parse(endsAt),
  ])

const minute = 60_000
/** Scores move while an event runs, and judges still add points after it. At other times one look is enough. */
export const watchFrom = ({ startsAt }: Timed) => Date.parse(startsAt) - 15 * minute
export const watchUntil = ({ endsAt }: Timed) => Date.parse(endsAt) + 3 * 60 * minute
export const isWatched = (event: Timed, now: number) =>
  now >= watchFrom(event) && now < watchUntil(event)
