import type { Metadata, Route } from 'next'
import { notFound } from 'next/navigation'
import { Yak } from '@/components/art/yak'
import { ButtonLink } from '@/components/button'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { FilterChipLink } from '@/components/filter-chip'
import { StateMessage } from '@/components/layout/state-message'
import { eventLine, eventPart } from '@/features/events/event-head'
import { eventForStaff, eventId } from '@/features/events/staff'
import { eventsWithPeople } from '@/features/registration/people'
import { PeopleButtons } from '@/features/registration/people-dialogs'
import { PeopleView } from '@/features/registration/people-view'
import { eventSteps } from '@/features/tour/steps/events'
import { rightNow } from '@/lib/made-at'

export const metadata: Metadata = { title: 'Registrations' }
export const instant = false

/** The same list as on the page of an event, one press away for each event that takes sign-ups. */
export default staffPage<PageProps<'/dashboard/registrations'>>(
  { right: 'events' },
  async ({ searchParams }) => {
    const [asked] = [(await searchParams).event].flat()
    const now = await rightNow()
    const events = await eventsWithPeople(now)
    const listed = asked ? events.find(({ slug }) => slug === asked) : events[0]
    const chosen = listed?.id ?? (asked && (await eventId(asked)))
    const event = chosen ? await eventForStaff(chosen) : null
    if (asked && !event) notFound()
    if (!event) {
      return (
        <>
          <PageHead title="Registrations" text="Only people who run events see this list." />
          <div className="border border-default bg-surface">
            <StateMessage
              title="No event takes sign-ups"
              text="Published events with a form on our website show here."
              art={<Yak pose="search" />}
            >
              <ButtonLink href="/dashboard/events">See the events</ButtonLink>
            </StateMessage>
          </div>
        </>
      )
    }
    const { id, slug, isPublished, registration, endsAt } = event
    // An older event is not in the short list, but a link to it still works.
    const chips = listed ? events : [event, ...events]
    return (
      <>
        <PageHead
          title="Registrations"
          text="Only people who run events see this list."
          tour={eventSteps.registrations}
        >
          <PeopleButtons key={id} event={id} canDownload={event.people > 0} />
        </PageHead>
        <nav aria-label="Which event" data-tour="event-choice">
          <ul className="flex flex-wrap gap-2">
            {chips.map(({ slug, title }) => (
              <li key={slug} className="max-w-full">
                <FilterChipLink
                  href={`/dashboard/registrations?event=${slug}` as Route}
                  selected={slug === event.slug}
                  className="h-auto! min-h-10 max-w-full py-2 wrap-anywhere whitespace-normal!"
                >
                  {title}
                </FilterChipLink>
              </li>
            ))}
          </ul>
        </nav>
        <div data-tour="event-link" className="flex flex-wrap items-center justify-between gap-4">
          <p>{eventLine(event)}</p>
          <ButtonLink href={eventPart(id, 'people')} variant="secondary" size="md">
            Open the event
          </ButtonLink>
        </div>
        <PeopleView
          event={{
            id,
            slug,
            isPublished,
            way: registration.way,
            isOver: Date.parse(endsAt) <= now,
          }}
        />
      </>
    )
  },
)
