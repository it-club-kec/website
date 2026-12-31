import { cx } from '@/lib/cx'
import type { Ranked } from './ranked'
import { count } from './words'

const steps = [
  { place: 2, look: 'h-55 bg-inverse text-inverse' },
  { place: 1, look: 'h-70 bg-brand text-on-brand' },
  { place: 3, look: 'h-45 bg-warm text-on-brand' },
]

/** A picture of the first three. The list below it says the same, so a screen reader skips this. */
export function Podium({ teams }: { teams: Ranked[] }) {
  return (
    <div aria-hidden="true" className="grid grid-cols-3 items-end gap-2 tablet:gap-6">
      {steps.map(({ place, look }) => {
        const team = teams[place - 1]
        return (
          <div key={place} className="grid min-w-0 grid-cols-1 gap-4">
            {team && (
              <div>
                <p className="line-clamp-2 type-label-lg wrap-anywhere tablet:type-heading-md">
                  {team.name}
                </p>
                <p className="text-muted tabular-nums">
                  {count(team.points, team.unit ?? 'point')}
                </p>
              </div>
            )}
            <div
              className={cx(
                'flex items-end p-3 forced-color-adjust-none [clip-path:polygon(0_0,calc(100%-3rem)_0,100%_3rem,100%_100%,0_100%)] tablet:p-6',
                look,
              )}
            >
              <span className="type-display-xl">{place}</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}
