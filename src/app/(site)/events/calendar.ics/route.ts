import { calendarFeed } from '@/features/events/calendar-file'
import { publishedEvents } from '@/features/events/queries'
import { siteLink } from '@/lib/links'

/** Calendars ask for this address again and again, so a change arrives by itself. */
export async function GET() {
  const events = await publishedEvents()
  const file = calendarFeed(
    events.map((event) => ({ ...event, address: siteLink(`/events/${event.slug}`) })),
  )
  return new Response(file, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="kec-it-club.ics"',
    },
  })
}
