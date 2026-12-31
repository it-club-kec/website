import type { CtfBoard } from './board'

/** The next larger of 1, 2, 5, 10, 20, 50 and so on. */
function niceStep(size: number) {
  const power = 10 ** Math.floor(Math.log10(size))
  return [1, 2, 5, 10].map((step) => step * power).find((step) => step >= size) ?? size
}

/** Everything in percent of the plot, so it fits any width. Null when there is nothing to draw. */
export function drawChart(lines: CtfBoard['lines'], from: number, until: number, now: number) {
  const best = Math.max(0, ...lines.flatMap(({ steps }) => steps.map(({ total }) => total)))
  if (best === 0 || until <= from) return null
  // The clock of a phone can be behind the last points.
  const end = Math.max(now, ...lines.flatMap(({ steps }) => steps.map(({ at }) => Date.parse(at))))
  const step = Math.max(1, niceStep(best / 3))
  const top = step * Math.ceil(best / step)
  const within = (percent: number) => Math.round(Math.min(100, Math.max(0, percent)) * 100) / 100
  const x = (time: number) => within(((time - from) / (until - from)) * 100)
  const y = (total: number) => within(100 - (total / top) * 100)
  return {
    marks: Array.from({ length: top / step + 1 }, (_, index) => ({
      total: top - index * step,
      y: y(top - index * step),
    })),
    paths: lines.map(({ team, steps }) => ({
      team,
      total: steps.at(-1)?.total ?? 0,
      path: `M0 100${steps.map(({ at, total }) => `H${x(Date.parse(at))}V${y(total)}`).join('')}H${x(end)}`,
    })),
  }
}
