'use client'

import { monthName } from '@/lib/months'
import { cx } from '@/lib/cx'
import { controlLook } from '../field'
import { Icon } from '../icon'

/** Jumps to a month or a whole year of a long list. `months` are like '2027-02', newest first. */
export function MonthSelect({
  months,
  when,
  onWhen,
}: {
  months: string[]
  when?: string
  onWhen: (when: string | undefined) => void
}) {
  // The chosen one stays in the list, also when nothing is left in it.
  const all = when && when.length > 4 && !months.includes(when) ? [when, ...months] : months
  const years = new Set([
    ...all.map((month) => month.slice(0, 4)),
    ...(when ? [when.slice(0, 4)] : []),
  ])
  return (
    <div className="relative w-full tablet:w-52 tablet:shrink-0">
      <select
        aria-label="Month"
        value={when ?? ''}
        onChange={(event) => onWhen(event.target.value || undefined)}
        className={cx(controlLook(), 'h-12 cursor-pointer truncate pr-11 pl-3')}
      >
        <option value="">Any time</option>
        {[...years]
          .sort()
          .reverse()
          .map((year) => (
            <optgroup key={year} label={year}>
              <option value={year}>All of {year}</option>
              {all
                .filter((month) => month.startsWith(year))
                .map((month) => (
                  <option key={month} value={month}>
                    {monthName(month)}
                  </option>
                ))}
            </optgroup>
          ))}
      </select>
      <Icon
        name="keyboard-arrow-down"
        size="lg"
        className="pointer-events-none absolute top-3 right-3"
      />
    </div>
  )
}
