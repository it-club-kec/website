'use client'

import type { Route } from 'next'
import { Icon } from '@/components/icon'
import { LiveBadge } from '@/components/cards/live-badge'
import { TextLink } from '@/components/link'
import { cx } from '@/lib/cx'
import { formatMoment } from '@/lib/time'
import { useNow } from '@/lib/use-now'
import { arenaNames, type ArenaEvent } from './arena'
import { arenaLooks } from './arena-card'
import type { Overview } from './board'
import { RankList } from './rank-list'
import { arenaStage, isWatched, watchFrom, watchUntil } from './stage'
import { useBoard } from './use-board'

export function OverviewBoards({
  arenas,
  first,
  madeAt,
}: {
  arenas: ArenaEvent[]
  first: Overview
  madeAt: number
}) {
  const now = useNow(
    madeAt,
    arenas.flatMap((arena) => [
      Date.parse(arena.startsAt),
      Date.parse(arena.endsAt),
      watchFrom(arena),
      watchUntil(arena),
    ]),
  )
  const { board } = useBoard(
    'overview',
    first,
    arenas.some((arena) => isWatched(arena, now)),
  )
  const started = arenas.filter((arena) => arenaStage(arena, now) !== 'before')
  const isOn = arenas.some((arena) => arenaStage(arena, now) === 'on')
  const [next] = arenas
  const heading = 'min-w-0 grow basis-32 type-heading-xl'

  if (started.length === 0) {
    return (
      <>
        <h2 className={heading}>The boards</h2>
        <div className="grid grid-cols-1 justify-items-start gap-4 bg-subtle p-[min(2rem,7.5vw)] tablet:py-12">
          <Icon name="trophy" size="xl" className="text-muted" />
          <div className="grid grid-cols-1 gap-2">
            <h3 className="type-heading-md">
              {next ? `Opens on ${formatMoment(next.startsAt)}` : 'Not open yet'}
            </h3>
            <p className="text-muted">Scores show here as soon as the first event starts.</p>
          </div>
        </div>
      </>
    )
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <h2 className={heading}>{isOn ? 'Who is winning' : 'The boards'}</h2>
        {isOn && <LiveBadge>Live</LiveBadge>}
      </div>
      {arenas.map((event) => {
        const { arena, startsAt } = event
        const teams = board[arena]
        return (
          <section key={arena} className="grid grid-cols-1 gap-4">
            <div className="flex flex-wrap items-center gap-x-4">
              <span
                aria-hidden="true"
                className={cx('size-4 shrink-0 forced-color-adjust-none', arenaLooks[arena].dot)}
              />
              <h3 className="min-w-0 grow type-heading-md">{arenaNames[arena]}</h3>
              <TextLink href={`/dristi/${arena}` as Route} prefetch={false}>
                Full board<span className="sr-only"> of {arenaNames[arena]}</span>
              </TextLink>
            </div>
            {teams.length > 0 ? (
              <RankList label={`The first teams of ${arenaNames[arena]}`} teams={teams} />
            ) : (
              <p className="border-y border-default py-6 text-muted">
                {started.includes(event)
                  ? 'No scores yet. The board fills up with the first points.'
                  : `Starts on ${formatMoment(startsAt)}.`}
              </p>
            )}
          </section>
        )
      })}
    </>
  )
}
