import type { Route } from 'next'
import { pageMetadata } from '@/app/metadata'
import { publicPages } from '@/app/public-pages'
import { ButtonLink } from '@/components/button'
import { AnyLink } from '@/components/cards/any-link'
import { EmptySection } from '@/components/cards/empty-section'
import { EventsView } from '@/features/events/events-view'
import { publishedEvents } from '@/features/events/queries'
import { siteSettings } from '@/features/site/queries'
import { siteLink } from '@/lib/links'
import { madeAt } from '@/lib/made-at'

/** `webcal:` makes a calendar follow the address instead of copying it once. */
const feed = siteLink('/events/calendar.ics').replace(/^https?:/, 'webcal:')
export const metadata = pageMetadata(publicPages.events)

export default async function EventsPage() {
  const [events, { discordUrl }, now] = await Promise.all([
    publishedEvents(),
    siteSettings(),
    madeAt(),
  ])
  return (
    <>
      <EventsView
        events={events}
        madeAt={now}
        nothingPlanned={<EmptySection kind="events" heading="h3" href={discordUrl} />}
        nothingOfThisKind={
          <EmptySection
            kind="events"
            heading="h3"
            title="Nothing like this right now"
            message="Look at all events, or join our Discord to hear about new ones."
            href={discordUrl}
          />
        }
      />
      <section data-theme="light" className="bg-brand text-default">
        <div className="page-width flex flex-col items-start gap-8 section-space tablet:flex-row tablet:items-center">
          <div className="grid min-w-0 grow gap-2">
            <h2 className="type-display-lg">Never miss one</h2>
            <p className="type-body-lg">
              Hear about new events on our Discord, or follow them all in your own calendar.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <AnyLink as={ButtonLink} href={discordUrl}>
              Join our Discord
            </AnyLink>
            <ButtonLink href={feed as Route} target="_top" prefetch={false} variant="secondary">
              Follow our calendar
            </ButtonLink>
          </div>
        </div>
      </section>
    </>
  )
}
