import type { Route } from 'next'
import { ButtonLink } from '@/components/button'
import { LiveBadge } from '@/components/cards/live-badge'
import { Mark } from '@/components/layout/logo'
import { formatMoment } from '@/lib/time'
import type { EventSummary } from './event'

/** The dark band for the event that comes first. Dark in both themes. */
export function NextEvent({ event, isOn }: { event: EventSummary; isOn: boolean }) {
  return (
    <section
      data-theme="dark"
      aria-labelledby="next-event"
      className="bg-canvas text-default desktop:flex desktop:min-h-110"
    >
      <div className="relative h-60 shrink-0 overflow-clip bg-brand desktop:h-auto desktop:w-[45%]">
        <Mark
          main="fill-(--kec-volt-600)"
          accent="fill-(--kec-neutral-900)"
          className="absolute -top-7.5 left-10 w-93 tablet:left-14.5 tablet:w-182 desktop:left-13 desktop:w-154"
        />
      </div>
      <div className="flex min-w-0 flex-col items-start justify-center gap-4 px-(--kec-layout-margin) py-12 desktop:pl-16">
        <LiveBadge>{isOn ? 'On now' : 'Next'}</LiveBadge>
        <h2 id="next-event" className="max-w-full type-display-lg">
          {event.title}
        </h2>
        <p className="type-body-lg text-muted">
          {event.summary}{' '}
          <time dateTime={event.startsAt} className="inline-block text-default">
            {formatMoment(event.startsAt)}
          </time>
        </p>
        {/* Loading the sign-up form early would take this page over its limit of 170 kB. */}
        <ButtonLink
          href={`/events/${event.slug}` as Route}
          prefetch={false}
          iconAfter="arrow-forward"
        >
          See the event
        </ButtonLink>
      </div>
    </section>
  )
}
