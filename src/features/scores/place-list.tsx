import { cx } from '@/lib/cx'
import type { StaffTeam } from './teams'

const most = 10

/** The board in short. A team without points stands on it too, as for visitors. */
export function PlaceList({ teams }: { teams: StaffTeam[] }) {
  const placed = teams
    .flatMap(({ place, ...team }) => (place === null ? [] : [{ ...team, place }]))
    .sort((a, b) => a.place - b.place)
  if (placed.length === 0) {
    return <p className="type-body-md text-muted">Every team is blocked, so the board is empty.</p>
  }
  return (
    <>
      <ol>
        {placed.slice(0, most).map(({ id, name, points, place }) => {
          const leads = place === 1 && points > 0
          return (
            <li
              key={id}
              className={cx(
                'flex min-h-14 items-center gap-3 border-b px-3 py-2',
                leads ? 'border-transparent bg-brand text-on-brand' : 'border-default',
              )}
            >
              <span className="min-w-6 type-heading-md tabular-nums">
                <span className="sr-only">Place </span>
                {place}
              </span>
              <span className="min-w-0 flex-1 type-label-lg wrap-anywhere">{name}</span>
              <span className="type-heading-sm tabular-nums">
                {points}
                <span className="sr-only"> points</span>
              </span>
            </li>
          )
        })}
      </ol>
      {placed.length > most && (
        <p className="type-body-sm text-muted">
          The first {most} of {placed.length} teams.
        </p>
      )}
    </>
  )
}
