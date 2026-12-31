import type { Route } from 'next'
import type { ReactNode } from 'react'
import { PageHead } from '@/components/dashboard/page-head'
import { FilterChipLink, FilterChipReload } from '@/components/filter-chip'
import type { Step } from '@/features/tour/step'
import { IfCertificates } from '@/features/certificates/may-see'
import { formatDay, formatTimes } from '@/lib/time'

const parts = {
  people: 'People',
  registration: 'Registration',
  'check-in': 'Check-in',
  emails: 'Emails',
  photos: 'Photos',
  feedback: 'Feedback',
  certificates: 'Certificates',
  details: 'Details',
}
export type EventPart = keyof typeof parts

/** The people are the first page of an event. */
export const eventPart = (id: number, part: EventPart) =>
  `/dashboard/events/${id}${part === 'people' ? '' : `/${part}`}` as Route

/** "14 February 2027, 10:00 to 13:00, Computer lab" */
export const eventLine = (event: {
  startsAt: string
  endsAt: string
  place: string
  isCancelled?: boolean
}) => {
  const times = formatTimes(event.startsAt, event.endsAt)
  const day = formatDay(event.startsAt)
  return [
    event.isCancelled && 'Cancelled',
    times.includes(',') ? times : `${day}, ${times}`,
    event.place,
  ]
    .filter(Boolean)
    .join(', ')
}

/** The title of an event and the way to its other pages. `children` are the buttons. */
export function EventHead({
  id,
  title,
  text,
  current,
  tour,
  children,
}: {
  id: number
  title: string
  text: ReactNode
  current: EventPart
  tour?: readonly Step[]
  children?: ReactNode
}) {
  return (
    <>
      <PageHead title={title} text={text} tour={tour}>
        {children}
      </PageHead>
      <nav aria-label="Parts of this event" data-tour="event-tabs">
        <ul className="flex flex-wrap gap-2">
          {(Object.keys(parts) as EventPart[]).map((part) => {
            const tab = (
              <li key={part}>
                {part === 'check-in' ? (
                  // Only a page that the browser loads itself may use the camera.
                  <FilterChipReload href={eventPart(id, part)} selected={part === current}>
                    {parts[part]}
                  </FilterChipReload>
                ) : (
                  <FilterChipLink href={eventPart(id, part)} selected={part === current}>
                    {parts[part]}
                  </FilterChipLink>
                )}
              </li>
            )
            return part === 'certificates' ? <IfCertificates key={part}>{tab}</IfCertificates> : tab
          })}
        </ul>
      </nav>
    </>
  )
}
