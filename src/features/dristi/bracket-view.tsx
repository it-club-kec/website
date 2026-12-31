import { LiveBadge } from '@/components/cards/live-badge'
import { cx } from '@/lib/cx'
import { formatMoment, formatTime, nepalDay } from '@/lib/time'
import { winnerOf, type Bracket, type Cell } from './bracket'

/**
 * One knockout tree. On a phone the rounds stand below each other, without lines.
 * `now` decides whether a planned match shows only its time or also its day.
 */
export function BracketView({ bracket: { game, rounds }, now }: { bracket: Bracket; now: number }) {
  // Only a full tree has lines: each round then holds half of the places of the one before.
  const isTree = rounds.every(
    ({ cells }, index) => index === 0 || cells.length * 2 === rounds[index - 1]!.cells.length,
  )
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={`${game} matches`}
      className="relative tablet:overflow-x-auto"
    >
      <ol className="flex flex-col gap-10 tablet:flex-row tablet:gap-0 tablet:pt-14">
        {rounds.map(({ title, cells }, round) => (
          <li
            key={title}
            className={cx(
              'flex min-w-0 flex-col tablet:shrink-0 tablet:grow tablet:flex-row',
              round > 0 && isTree ? 'tablet:basis-86 desktop:basis-110' : 'tablet:basis-70',
            )}
          >
            {round > 0 && isTree && <Lines cells={cells} before={rounds[round - 1]!.cells} />}
            <ol className="flex min-w-0 flex-1 flex-col gap-8 tablet:gap-0">
              {cells.map((cell, index) => (
                <li
                  key={index}
                  className={cx(
                    'flex flex-col justify-center tablet:flex-1 tablet:py-4',
                    !cell && 'max-tablet:hidden',
                  )}
                >
                  <div className="relative">
                    {index === cells.findIndex(Boolean) && (
                      <h3 className="pb-4 type-label-lg text-muted tablet:absolute tablet:bottom-full">
                        {title}
                      </h3>
                    )}
                    {cell && <MatchCard cell={cell} now={now} />}
                  </div>
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** From two matches to the one between their winners. An empty place sends no line. */
function Lines({ cells, before }: { cells: (Cell | null)[]; before: (Cell | null)[] }) {
  return (
    <div aria-hidden="true" className="flex w-16 shrink-0 flex-col max-tablet:hidden desktop:w-40">
      {cells.map((_, index) => {
        const [upper, lower] = [before[index * 2], before[index * 2 + 1]]
        return (
          <svg
            key={index}
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="min-h-0 w-full flex-1 fill-none stroke-(--kec-border-strong)"
          >
            {upper && <path {...thin} d="M0 25H40L50 30V50" />}
            {lower && <path {...thin} d="M0 75H40L50 70V50" />}
            {(upper || lower) && <path {...thin} d="M50 50H100" />}
          </svg>
        )
      })}
    </div>
  )
}
const thin = { vectorEffect: 'non-scaling-stroke', strokeWidth: 1.5 } as const

function MatchCard({ cell: { number, match }, now }: { cell: Cell; now: number }) {
  const winner = match && winnerOf(match)
  const isLive = match?.state === 'live'
  return (
    <div className={cx('border bg-surface', isLive ? 'border-strong' : 'border-default')}>
      <div className="flex min-h-9.5 flex-wrap items-center justify-between gap-x-4 px-4 pt-3 pb-2 type-label-md text-muted">
        <span>Match {number}</span>
        {isLive ? <LiveBadge>Live</LiveBadge> : <span>{match ? when(match, now) : ''}</span>}
      </div>
      {([1, 2] as const).map((side) => {
        const score = match?.[`score${side}`]
        return (
          <p
            key={side}
            className={cx(
              'flex min-h-12 items-center justify-between gap-4 px-4 py-3 type-label-lg desktop:min-h-13',
              winner === side && 'bg-brand text-on-brand',
            )}
          >
            <span className="min-w-0 wrap-anywhere">
              {match?.[`team${side}`] ?? 'To be decided'}
              {winner === side && <span className="sr-only">, winner</span>}
            </span>
            <span className="type-heading-sm tabular-nums">
              {score ?? (
                <>
                  <span aria-hidden="true">-</span>
                  <span className="sr-only">no score yet</span>
                </>
              )}
            </span>
          </p>
        )
      })}
    </div>
  )
}

function when({ state, at }: NonNullable<Cell['match']>, now: number) {
  if (state === 'done') return 'Finished'
  if (!at) return ''
  return nepalDay(Date.parse(at)) === nepalDay(now) ? formatTime(at) : formatMoment(at)
}
