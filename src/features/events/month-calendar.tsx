'use client'

import type { Route } from 'next'
import Link from 'next/link'
import { useState } from 'react'
import { IconButton } from '@/components/button'
import { cx } from '@/lib/cx'
import { nepalDay } from '@/lib/time'
import type { EventSummary } from './event'
import { eventsOn, monthDays, monthName, moveMonth } from './month'

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const looks = {
  event:
    'bg-primary type-body-md-strong text-on-primary transition-[background-color] duration-hover hover:bg-primary-hover active:bg-primary-pressed',
  today: 'type-body-md-strong',
  outside: 'text-subtle',
  usual: '',
}

/** A day with an event is a link to it. A day with more opens a list of them. */
export function MonthCalendar({
  events,
  now,
  className,
}: {
  events: Pick<EventSummary, 'slug' | 'title' | 'startsAt' | 'endsAt'>[]
  now: number
  className?: string
}) {
  const today = nepalDay(now)
  const [chosen, choose] = useState<string | null>(null)
  const month = chosen ?? today.slice(0, 7)
  const days = monthDays(month)

  return (
    <section
      aria-label="Calendar"
      className={cx('relative w-85 max-w-full border border-default bg-raised p-4', className)}
    >
      <div className="flex h-12 items-center gap-2">
        <IconButton
          variant="ghost"
          size="md"
          icon="chevron-left"
          label="Month before"
          onClick={() => choose(moveMonth(month, -1))}
        />
        <p aria-live="polite" className="min-w-0 grow text-center type-heading-sm">
          {monthName(month)}
        </p>
        <IconButton
          variant="ghost"
          size="md"
          icon="chevron-right"
          label="Next month"
          onClick={() => choose(moveMonth(month, 1))}
        />
      </div>
      <table className="mt-2 w-full table-fixed text-center">
        <thead>
          <tr>
            {weekdays.map((name) => (
              <th key={name} scope="col" abbr={name} className="h-6 type-label-sm text-muted">
                {name[0]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[0, 7, 14, 21, 28, 35].map((first) => (
            <tr key={first}>
              {days.slice(first, first + 7).map((day) => (
                <Day
                  key={day}
                  day={day}
                  events={eventsOn(events, day)}
                  isToday={day === today}
                  isOutside={!day.startsWith(month)}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function Day({
  day,
  events,
  isToday,
  isOutside,
}: {
  day: string
  events: { slug: string; title: string }[]
  isToday: boolean
  isOutside: boolean
}) {
  const look = events.length ? 'event' : isToday ? 'today' : isOutside ? 'outside' : 'usual'
  const className = cx(
    'mx-auto grid size-11 max-w-full place-items-center',
    looks[look],
    isToday && 'border-2 border-strong bg-clip-content p-1',
  )
  const number = Number(day.slice(8))
  const [first, second] = events
  const link = (slug: string) => `/events/${slug}` as Route
  return (
    <td aria-current={isToday ? 'date' : undefined} className="pt-2">
      {first && second ? (
        <details name="day">
          <summary
            className={cx(className, 'cursor-pointer list-none [&::-webkit-details-marker]:hidden')}
          >
            {number}
            <span className="sr-only">: {events.length} events</span>
          </summary>
          <ul className="absolute inset-x-4 z-10 mt-1 border border-default bg-raised py-1 text-start shadow-raised">
            {events.map(({ slug, title }) => (
              <li key={slug}>
                <Link
                  href={link(slug)}
                  className="block bg-quiet px-3 py-2 wrap-anywhere hover:bg-quiet-hover active:bg-quiet-pressed"
                >
                  {title}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      ) : first ? (
        <Link href={link(first.slug)} className={className}>
          {number}
          <span className="sr-only">: {first.title}</span>
        </Link>
      ) : (
        <span className={className}>{number}</span>
      )}
    </td>
  )
}
