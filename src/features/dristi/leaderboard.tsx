'use client'

import type { ReactNode } from 'react'
import type { Team } from './arena'
import type { EmptyScores } from './empty-boards'
import { Age } from './moving-time'
import { Podium } from './podium'
import type { Ranked } from './ranked'
import { RankList } from './rank-list'
import type { ArenaStage } from './stage'
import { TeamPlace } from './team-place'

export function Leaderboard({
  event,
  empty,
  stage,
  isOpen,
  teams,
  shown = teams,
  team,
  updatedAt,
  podium = false,
  children,
}: {
  event: number
  empty: EmptyScores
  stage: ArenaStage
  isOpen: boolean
  teams: Ranked[]
  /** Fewer teams, or another order, when people chose a filter. */
  shown?: Ranked[]
  team: Team | null
  updatedAt: number | null
  podium?: boolean
  /** The filters. */
  children?: ReactNode
}) {
  const unit = teams.some((one) => one.unit === 'commit') ? 'commits' : 'points'
  const hasPoints = teams.some(({ points }) => points > 0)
  return (
    <section
      id="board"
      className="page-width grid grid-cols-1 gap-8 pt-(--kec-layout-section) tablet:gap-10"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <h2 className="max-w-full type-heading-xl wrap-anywhere">Leaderboard</h2>
        {hasPoints && updatedAt && <Age at={updatedAt} />}
      </div>
      {hasPoints ? (
        <>
          {children}
          {podium && <Podium teams={shown.filter(({ points }) => points > 0)} />}
          <RankList label={`Teams by ${unit}`} teams={shown} mine={team?.id} short={10} />
        </>
      ) : (
        empty[isOpen ? 'open' : stage]
      )}
      {(stage !== 'before' || team) && (
        <TeamPlace
          event={event}
          team={team}
          isOver={stage === 'over'}
          row={hasPoints ? teams.find(({ id }) => id === team?.id) : undefined}
        >
          {hasPoints
            ? 'A new team shows up here in a minute. If yours does not, ask a club member.'
            : `Your place shows here after the first ${unit}.`}
        </TeamPlace>
      )}
    </section>
  )
}
