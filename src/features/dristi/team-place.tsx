'use client'

import { lazy, Suspense, type ReactNode } from 'react'
import { Button } from '@/components/button'
import type { Team } from './arena'
import { CodeEntry } from './code-entry'
import type { Ranked } from './ranked'
import { RankRow } from './rank-list'

/** Only for a team that this device knows. Everybody else does not load it. */
const ForgetTeam = lazy(() =>
  import('./forget-team').then(
    (file) => ({ default: file.ForgetTeam }),
    () => ({ default: () => <p className="type-body-sm">Not your team? Load the page again.</p> }),
  ),
)

/** Asks once for the team code, then shows the row of that team on every visit. */
export function TeamPlace({
  event,
  team,
  row,
  isOver,
  children,
}: {
  event: number
  team: Team | null
  row: Ranked | undefined
  isOver: boolean
  /** Said while the team has no row. */
  children: ReactNode
}) {
  if (team) {
    return (
      <Known team={team} row={row}>
        {children}
      </Known>
    )
  }
  return (
    <section
      aria-label="Your team"
      className="grid grid-cols-1 gap-4 border border-default bg-subtle p-4 tablet:p-6 desktop:grid-cols-[minmax(0,1fr)_auto] desktop:gap-10"
    >
      <div className="self-center">
        <h3 className="type-heading-sm">{isOver ? 'Did you play?' : 'Playing today?'}</h3>
        <p className="text-muted">
          Enter your team code to see your place. You do not need an account.
        </p>
      </div>
      <CodeEntry event={event} />
    </section>
  )
}

function Known({
  team,
  row,
  children,
}: {
  team: Team
  row: Ranked | undefined
  children: ReactNode
}) {
  return (
    <section aria-label="Your team" className="grid grid-cols-1 gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h3 className="type-heading-sm">Your place</h3>
        <Suspense
          fallback={
            <Button variant="ghost" size="sm" loading>
              Not your team?
            </Button>
          }
        >
          <ForgetTeam arena={team.arena} />
        </Suspense>
      </div>
      {row ? (
        <RankRow team={row} isMine as="div">
          Remembered on this device
        </RankRow>
      ) : (
        <p className="border border-default bg-subtle p-4 tablet:p-6">
          You play as {team.name}. {children}
        </p>
      )}
    </section>
  )
}
