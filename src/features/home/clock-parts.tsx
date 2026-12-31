'use client'

import type { ReactNode } from 'react'
import { EventCard, EventRow } from '@/components/cards/event-card'
import { HomeStrip } from '@/components/cards/home-strip'
import type { EventSummary } from '@/features/events/event'
import { upcoming } from '@/features/events/timeline'
import { useNow } from '@/lib/use-now'
import { stripAt, stripChanges, type StripFacts } from './strip'

export function StripNow({ builtAt, ...facts }: StripFacts & { builtAt: number }) {
  return <HomeStrip {...stripAt(useNow(builtAt, stripChanges(facts)), facts)} />
}

/** Three cards on a computer, four rows on smaller screens. */
export function ComingUp({
  builtAt,
  events,
  empty,
}: {
  builtAt: number
  events: EventSummary[]
  /** Drawn by the server, so its picture and words are not in the script of Home. */
  empty: ReactNode
}) {
  const now = useNow(
    builtAt,
    events.map(({ endsAt }) => Date.parse(endsAt)),
  )
  const next = upcoming(events, now).slice(0, 4)
  if (next.length === 0) return empty
  return (
    <>
      <div className="grid grid-cols-3 gap-6 max-desktop:hidden">
        {next.slice(0, 3).map((event) => (
          <EventCard key={event.slug} event={event} />
        ))}
      </div>
      <div className="desktop:hidden">
        {next.map((event) => (
          <EventRow key={event.slug} event={event} />
        ))}
      </div>
    </>
  )
}
