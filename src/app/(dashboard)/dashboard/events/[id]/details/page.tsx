import type { Metadata } from 'next'
import { staffPage } from '@/components/dashboard/staff-page'
import { EventForm } from '@/features/events/event-form'
import { eventOr404, picturesOf } from '@/features/events/staff'
import { rightNow } from '@/lib/made-at'
import { formatAgo } from '@/lib/time'

export const metadata: Metadata = { title: 'Event details' }
export const instant = false

export default staffPage<PageProps<'/dashboard/events/[id]/details'>>(
  { right: 'events' },
  async ({ params }) => {
    const { details, updatedAt, ...event } = await eventOr404(params)
    const [now, pictures] = await Promise.all([rightNow(), picturesOf(details)])
    const { id, version, slug, title, isPublished, isCancelled, people } = event
    const ago = formatAgo(updatedAt, now)
    return (
      <EventForm
        key={id}
        event={{
          id,
          version,
          slug,
          title,
          isPublished,
          people,
          canCancel: isPublished && !isCancelled && Date.parse(event.startsAt) > now,
          text: `Saved ${ago.charAt(0).toLowerCase()}${ago.slice(1)}`,
        }}
        details={details}
        pictures={pictures}
      />
    )
  },
)
