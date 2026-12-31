import type { Route } from 'next'
import type { EventSummary } from '@/features/events/event'

export const arenas = ['hackathon', 'ctf', 'games'] as const
export type Arena = (typeof arenas)[number]
export const arenaNames: Record<Arena, string> = {
  hackathon: 'Hackathon',
  ctf: 'CTF',
  games: 'Games',
}

export const isArena = (text: unknown): text is Arena => arenas.some((arena) => arena === text)

/** One event of the festival. Its `registration` counts teams, not people. */
export type ArenaEvent = Pick<
  EventSummary,
  'slug' | 'title' | 'summary' | 'startsAt' | 'endsAt' | 'registration'
> & {
  id: number
  arena: Arena
  teamSize: number
  /** It waits for Dristi. See events/opening.ts. */
  isHeld?: true
  /** Not part of Dristi. Its pages are below /events. */
  isOwn?: true
  /** The number of commits is the score. */
  isByCommits?: boolean
}

export const addressesOf = ({
  arena,
  slug,
  isOwn,
}: Pick<ArenaEvent, 'arena' | 'slug' | 'isOwn'>) =>
  isOwn
    ? { board: `/events/${slug}/board` as Route, register: `/events/${slug}/register` as Route }
    : {
        board: `/dristi/${arena}` as Route,
        register: `/dristi/register?event=${arena}` as Route,
      }

/** What this device may know about its own team. The code itself is only in a cookie no script can read. */
export type Team = { id: number; name: string; event: number; arena: Arena; board: Route }

/** Only what the parts in the browser need. The long texts of an event stay on the server. */
export const slim = ({
  id,
  arena,
  slug,
  title,
  summary,
  startsAt,
  endsAt,
  registration,
  teamSize,
  isHeld,
  isOwn,
  isByCommits,
}: ArenaEvent): ArenaEvent => ({
  ...{ id, arena, slug, title, summary },
  ...{ startsAt, endsAt, registration, teamSize, isHeld, isOwn, isByCommits },
})
