'use client'

import { useState, type ReactNode } from 'react'
import { EventCard, EventRow } from '@/components/cards/event-card'
import { pages } from '@/components/layout/nav'
import { PageTop } from '@/components/layout/page-top'
import { SectionHeading } from '@/components/layout/section-heading'
import { cx } from '@/lib/cx'
import { useNow } from '@/lib/use-now'
import type { EventSummary } from './event'
import { KindFilter, ofKind } from './kind-filter'
import { MonthCalendar } from './month-calendar'
import { NextEvent } from './next-event'
import { past, upcoming } from './timeline'

/** The clock moves events from "Coming up" to "Past", so the browser has the whole list and can filter it too. */
export function EventsView({
  events,
  madeAt,
  nothingPlanned,
  nothingOfThisKind,
}: {
  events: EventSummary[]
  madeAt: number
  nothingPlanned: ReactNode
  nothingOfThisKind: ReactNode
}) {
  const now = useNow(
    madeAt,
    events.flatMap(({ startsAt, endsAt }) => [Date.parse(startsAt), Date.parse(endsAt)]),
  )
  const [chosen, choose] = useState('All')
  const shown = ofKind(events, chosen)
  const onlyPast = chosen === 'Past'
  const coming = onlyPast ? [] : upcoming(shown, now)
  const gone = past(shown, now).slice(0, chosen === 'All' ? 3 : undefined)
  const [next] = coming

  return (
    <>
      <PageTop
        title="Events"
        intro="Workshops, contests and talks at Kathmandu Engineering College."
      >
        {events.length > 0 && <KindFilter chosen={chosen} onChoose={choose} more={['Past']} />}
        <p role="status" className="sr-only">
          {chosen !== 'All' &&
            `${onlyPast ? '' : `${coming.length} coming up, `}${gone.length} past`}
        </p>
      </PageTop>

      {next && <NextEvent event={next} isOn={Date.parse(next.startsAt) <= now} />}

      {!onlyPast && (
        <section
          className={cx(
            'page-width grid grid-cols-1 gap-x-16 gap-y-6 pb-(--kec-layout-section) desktop:grid-cols-[minmax(0,1fr)_auto]',
            next && 'pt-(--kec-layout-section)',
          )}
        >
          <div className="desktop:col-span-2">
            <SectionHeading title="Coming up" />
          </div>
          {/* Without events the box is as high as the calendar next to it. */}
          <div className="grid min-w-0">
            {next ? (
              <Rows events={coming} />
            ) : chosen === 'All' ? (
              nothingPlanned
            ) : (
              nothingOfThisKind
            )}
          </div>
          <MonthCalendar events={shown} now={now} className="self-start max-tablet:hidden" />
        </section>
      )}

      {onlyPast && gone.length === 0 && (
        <div className="page-width pb-(--kec-layout-section)">{nothingOfThisKind}</div>
      )}

      {gone.length > 0 && (
        <section className="bg-subtle">
          <div className="page-width grid grid-cols-1 gap-8 section-space tablet:gap-10">
            <SectionHeading
              title="Past events"
              link={{ label: 'See photos', href: pages.gallery.href }}
            />
            <div className="desktop:hidden">
              <Rows events={gone} />
            </div>
            <ul className="grid grid-cols-3 gap-6 max-desktop:hidden">
              {gone.map((event) => (
                <li key={event.slug} className="grid">
                  <EventCard event={event} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </>
  )
}

function Rows({ events }: { events: EventSummary[] }) {
  return (
    <ul>
      {events.map((event) => (
        <li key={event.slug}>
          <EventRow event={event} />
        </li>
      ))}
    </ul>
  )
}
