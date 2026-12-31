import type { Metadata } from 'next'
import { staffPage } from '@/components/dashboard/staff-page'
import { CheckIn } from '@/features/check-in/check-in'
import { UseOnPhone } from '@/features/check-in/use-on-phone'
import { EventHead, eventLine, eventPart } from '@/features/events/event-head'
import { eventOr404 } from '@/features/events/staff'
import { eventSteps } from '@/features/tour/steps/events'
import { siteLink } from '@/lib/links'
import { qrPicture } from '@/lib/qr'

export const metadata: Metadata = { title: 'Check-in' }
export const instant = false

/** The phone keeps this page to open it without internet, so no name of a guest may stand in it. */
export default staffPage<PageProps<'/dashboard/events/[id]/check-in'>>(
  { right: 'events' },
  async ({ params }) => {
    const event = await eventOr404(params)
    const { id, title, endsAt } = event
    return (
      <>
        <EventHead
          id={id}
          title={title}
          text={eventLine(event)}
          current="check-in"
          tour={eventSteps.checkIn}
        >
          <UseOnPhone picture={qrPicture(siteLink(eventPart(id, 'check-in') as `/${string}`))} />
        </EventHead>
        <CheckIn key={id} event={id} endsAt={endsAt} />
      </>
    )
  },
)
