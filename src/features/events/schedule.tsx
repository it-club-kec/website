'use client'

import { ScheduleRow } from '@/components/schedule-row'
import { formatDay, nepalDay } from '@/lib/time'
import { useNow } from '@/lib/use-now'
import type { EventDetails } from './event'

/** Marks what is going on right now. An event of several days gets a heading for each day. */
export function Schedule({
  steps,
  endsAt,
  madeAt,
}: Pick<EventDetails, 'endsAt'> & { steps: EventDetails['schedule']; madeAt: number }) {
  const starts = steps.map(({ startsAt }) => Date.parse(startsAt))
  const now = useNow(madeAt, [...starts, Date.parse(endsAt)])
  const current = now < Date.parse(endsAt) ? starts.findLast((start) => start <= now) : undefined
  const days = [...new Set(starts.map(nepalDay))]
  return (
    <section className="grid grid-cols-1 gap-4">
      <h2 className="type-heading-lg">What happens when</h2>
      {days.map((day) => (
        <div key={day} className="grid grid-cols-1 gap-2">
          {days.length > 1 && <h3 className="type-heading-sm">{formatDay(day)}</h3>}
          <ol>
            {steps.map(
              (step, index) =>
                nepalDay(Date.parse(step.startsAt)) === day && (
                  <ScheduleRow
                    key={index}
                    {...step}
                    isNow={Date.parse(step.startsAt) === current}
                  />
                ),
            )}
          </ol>
        </div>
      ))}
    </section>
  )
}
