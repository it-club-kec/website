import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Badge } from '@/components/badge'
import { ButtonLink } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { staffPage } from '@/components/dashboard/staff-page'
import { ProgressBar } from '@/components/progress-bar'
import { EventHead, eventLine, eventPart } from '@/features/events/event-head'
import { eventId, eventOr404 } from '@/features/events/staff'
import { PeopleButtons } from '@/features/registration/people-dialogs'
import { PeopleView } from '@/features/registration/people-view'
import { eventSteps } from '@/features/tour/steps/events'
import { rightNow } from '@/lib/made-at'
import { amount } from '@/lib/time'

export const metadata: Metadata = { title: 'People of an event' }
export const instant = false

export default staffPage<PageProps<'/dashboard/events/[id]'>>(
  { right: 'events' },
  async ({ params }) => {
    const { id: name } = await params
    // The overview knows an event by its public address only.
    if (!/^\d+$/.test(name)) redirect(eventPart(await eventId(name), 'people'))
    const event = await eventOr404(params)
    const { id, slug, title, isPublished, registration, waiting, people } = event
    const { way, seatLimit, seatsTaken, waitingList } = registration
    const isOver = Date.parse(event.endsAt) <= (await rightNow())
    const isFull = way === 'form' && seatLimit !== null && seatsTaken >= seatLimit
    return (
      <>
        <EventHead
          id={id}
          title={title}
          text={eventLine(event)}
          current="people"
          tour={eventSteps.people}
        >
          <PeopleButtons event={id} canAdd={isPublished} canDownload={people > 0} />
        </EventHead>
        <div className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[42fr_25fr]">
          <PeopleView event={{ id, slug, isPublished, way, isOver }} />
          <Box
            title="Seats"
            data-tour="event-seats"
            side={isFull && <Badge tone="warning">Full</Badge>}
          >
            {way === 'form' && seatLimit !== null ? (
              <ProgressBar
                label="Taken"
                value={seatsTaken}
                max={seatLimit}
                text={`${seatsTaken} of ${seatLimit}`}
              />
            ) : (
              <p>
                {seatsTaken > 0 ? amount(seatsTaken, 'person', 'people') : 'Nobody'} on the list.
                There is no limit.
              </p>
            )}
            {waiting > 0 && <p>{amount(waiting, 'person waits', 'people wait')} for a seat.</p>}
            {way === 'form' && (
              <>
                <p className="type-body-sm text-muted">
                  {waitingList
                    ? 'If someone cancels, the next person gets the seat and an email. You do nothing.'
                    : 'There is no waiting list. When all seats are taken, sign-up stops.'}
                </p>
                <ButtonLink
                  href={eventPart(id, 'registration')}
                  variant="secondary"
                  size="md"
                  className="justify-self-start"
                >
                  Change the seats
                </ButtonLink>
              </>
            )}
          </Box>
        </div>
      </>
    )
  },
)
