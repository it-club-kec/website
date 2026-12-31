import { calendarFile } from '@/features/events/calendar-file'
import { eventBySlug, publishedEvents } from '@/features/events/queries'
import { missingFile } from '@/features/site/missing-file'
import { siteLink } from '@/lib/links'

export async function generateStaticParams() {
  const events = await publishedEvents()
  return events.length ? events.map(({ slug }) => ({ slug })) : [{ slug: 'none' }]
}

export async function GET(_: Request, { params }: RouteContext<'/events/[slug]/calendar.ics'>) {
  const { slug } = await params
  const event = await eventBySlug(slug)
  if (!event || event.hasNoDate) return missingFile(`/events/${slug}`, 'calendar.ics')
  return new Response(calendarFile(event, siteLink(`/events/${slug}`)), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `inline; filename="${slug}.ics"`,
    },
  })
}
