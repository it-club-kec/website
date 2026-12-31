import { redirect } from 'next/navigation'
import { eventData, JsonLd, trailData } from '@/app/json-ld'
import { pageMetadata } from '@/app/metadata'
import { Badge } from '@/components/badge'
import { PageTop } from '@/components/layout/page-top'
import { addressesOf } from '@/features/dristi/arena'
import { ownHackathon } from '@/features/dristi/own-page'
import { currentFestival } from '@/features/dristi/queries'
import { TeamSignUp } from '@/features/dristi/team-sign-up'
import { CalendarLinks } from '@/features/events/calendar-links'
import { googleCalendarLink, outlookCalendarLink } from '@/features/events/calendar-file'
import { eventDescription, eventKinds, eventTitle } from '@/features/events/event'
import { EventBody } from '@/features/events/event-body'
import { EventFacts } from '@/features/events/event-facts'
import { eventBySlug, publishedEvents } from '@/features/events/queries'
import { SignUp } from '@/features/registration/sign-up'
import { MovedOrNotFound } from '@/features/site/moved'
import { siteSettings } from '@/features/site/queries'
import { siteLink } from '@/lib/links'
import { madeAt } from '@/lib/made-at'

type Props = PageProps<'/events/[slug]'>

export const ensureStatic = 'navigation'
export const instant = false

export async function generateStaticParams() {
  const events = await publishedEvents()
  return events.length ? events.map(({ slug }) => ({ slug })) : [{ slug: 'none' }]
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  const event = await eventBySlug(slug)
  if (!event) return { title: 'Page not found', robots: { index: false } }
  return pageMetadata({
    title: eventTitle(event),
    description: eventDescription(event),
    path: `/events/${slug}`,
    picture: event.cover,
  })
}

export default async function EventPage({ params }: Props) {
  const { slug } = await params
  const event = await eventBySlug(slug)
  if (!event) return <MovedOrNotFound path={`/events/${slug}`} />
  if (event.hasNoDate) redirect('/dristi')
  const [{ registrationOn, discordUrl }, now, dristi, own] = await Promise.all([
    siteSettings(),
    madeAt(),
    event.arena || event.kind === 'festival' ? currentFestival() : null,
    event.hasOwnTeams ? ownHackathon(slug) : null,
  ])

  const { title, place, startsAt, endsAt, schedule } = event
  const { registration } = own ?? event
  const arena = dristi?.arenas.find((part) => part.slug === slug)?.arena ?? null
  const address = siteLink(`/events/${slug}`)
  const signUp = {
    isOn: registrationOn,
    madeAt: now,
    facts: <EventFacts startsAt={startsAt} endsAt={endsAt} place={place} />,
    calendar: (
      <CalendarLinks
        google={googleCalendarLink(event, address)}
        outlook={outlookCalendarLink(event, address)}
        slug={slug}
      />
    ),
  }
  return (
    <>
      <JsonLd data={[eventData(event, now, registrationOn), trailData('events', event)]} />
      <PageTop
        tone="brand"
        mark
        label={<Badge>{eventKinds[event.kind]}</Badge>}
        title={title}
        intro={event.summary}
      />
      <div className="page-width flex flex-col gap-10 section-space desktop:flex-row-reverse desktop:items-start desktop:justify-between desktop:gap-20">
        <section
          aria-label="Date, place and sign-up"
          className="grid grid-cols-1 gap-6 border border-default bg-surface p-[min(1.5rem,7.5vw)] desktop:w-110 desktop:shrink-0"
        >
          {own || arena || dristi?.event.slug === slug ? (
            <TeamSignUp
              event={{ startsAt, endsAt, registration }}
              arena={arena}
              links={own ? addressesOf(own) : undefined}
              {...signUp}
            />
          ) : (
            <SignUp
              event={{
                slug,
                title,
                place,
                startsAt,
                endsAt,
                registration,
                cancelled: event.cancelled,
              }}
              discordUrl={discordUrl}
              {...signUp}
            />
          )}
        </section>
        <EventBody blocks={event.blocks} schedule={schedule} endsAt={endsAt} madeAt={now} />
      </div>
    </>
  )
}
