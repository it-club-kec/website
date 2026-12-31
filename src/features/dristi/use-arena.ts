'use client'

import { registrationChanges, registrationState } from '@/features/events/event'
import { useNow } from '@/lib/use-now'
import type { ArenaEvent } from './arena'
import type { BoardName, Boards } from './board'
import { canRegister } from './registration'
import { arenaStage, isWatched, watchFrom, watchUntil } from './stage'
import { useBoard } from './use-board'
import { useTeam } from './use-team'

export type ArenaPage<Name extends BoardName> = {
  event: ArenaEvent
  first: Boards[Name]
  madeAt: number
}

/** Everything on an arena page that moves: the clock, the board and the team of this device. */
export function useArena<Name extends Exclude<BoardName, 'overview'>>(
  name: Name,
  { event, first, madeAt }: ArenaPage<Name>,
) {
  const now = useNow(madeAt, [
    Date.parse(event.startsAt),
    Date.parse(event.endsAt),
    watchFrom(event),
    watchUntil(event),
    ...registrationChanges(event),
  ])
  const watched = isWatched(event, now)
  const registration = registrationState(event, now)
  // Its own board has the same shape.
  const address = event.isOwn ? (`own-${event.slug}` as Name) : name
  const { board, at } = useBoard(address, first, watched)
  const stage = arenaStage(event, now)
  return {
    now,
    board: event.isHeld && stage === 'before' ? null : board,
    /** Empty while nobody asks for new scores, because an age would then say nothing. */
    updatedAt: watched ? at : null,
    stage,
    isOpen: canRegister(registration),
    isFull: registration === 'full',
    team: useTeam(event.arena, event.id),
  }
}
