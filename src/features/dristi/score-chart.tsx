import { cx } from '@/lib/cx'
import { formatTime } from '@/lib/time'
import type { CtfBoard } from './board'
import { drawChart } from './chart'
import motion from './dristi.module.css'

/** Each team has its own dashes, so the lines differ without color too. */
const lines = [
  'stroke-(--kec-fg-default)',
  'stroke-(--kec-border-control) [stroke-dasharray:10_6]',
  'stroke-(--kec-bg-warm) [stroke-dasharray:3_4]',
]
const line = 'fill-none stroke-3 [vector-effect:non-scaling-stroke]'

/** The points of the first three teams from the start to the end of the event. */
export function ScoreChart({
  data,
  startsAt,
  endsAt,
  now,
}: {
  data: CtfBoard['lines']
  startsAt: string
  endsAt: string
  now: number
}) {
  const [from, until] = [Date.parse(startsAt), Date.parse(endsAt)]
  const chart = drawChart(data, from, until, now)
  if (!chart) return null
  const words = chart.paths.map(({ team, total }) => `${team} has ${total}`).join(', ')
  const times = [from, (from + until) / 2, until].map((time) => new Date(time).toISOString())
  return (
    <div className="grid grid-cols-1 content-start gap-4 border border-default bg-surface p-6 max-tablet:hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 className="type-heading-sm">Points over time</h2>
        <ul className="flex flex-wrap gap-x-6 gap-y-1">
          {chart.paths.map(({ team }, index) => (
            <li key={team} className="flex min-w-0 items-center gap-2 type-label-md wrap-anywhere">
              <svg viewBox="0 0 26 3" aria-hidden="true" className="h-0.75 w-6.5 shrink-0">
                <path d="M0 1.5h26" className={cx(line, lines[index])} />
              </svg>
              {team}
            </li>
          ))}
        </ul>
      </div>
      <div role="img" aria-label={`Points until now: ${words}.`}>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 type-label-md text-muted tabular-nums">
          <div className="relative h-56">
            {/* The widest number gives the column its width. */}
            <span className="invisible">{chart.marks[0]?.total}</span>
            {chart.marks.map(({ total, y }) => (
              <span
                key={total}
                className="absolute left-0 -translate-y-1/2"
                style={{ top: `${y}%` }}
              >
                {total}
              </span>
            ))}
          </div>
          <div className="relative h-56">
            {chart.marks.map(({ total, y }) => (
              <div
                key={total}
                className="absolute inset-x-0 border-t border-default"
                style={{ top: `${y}%` }}
              />
            ))}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className={cx('absolute inset-0 size-full overflow-visible', motion.draw)}
            >
              {chart.paths
                .map(({ team, path }, index) => (
                  <path key={team} d={path} className={cx(line, lines[index])} />
                ))
                .reverse()}
            </svg>
          </div>
          <div className="col-start-2 mt-2 flex justify-between">
            {times.map((time) => (
              <span key={time}>{formatTime(time)}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
