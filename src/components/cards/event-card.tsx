import { Badge } from '@/components/badge'
import { DateTile } from '@/components/date-tile'
import { Icon } from '@/components/icon'
import type { IconName } from '@/components/icon-names'
import { eventKinds, type EventSummary } from '@/features/events/event'
import { cx } from '@/lib/cx'
import { formatTimes } from '@/lib/time'
import {
  CardArrow,
  cardBase,
  cardFrame,
  CardLink,
  CardPicture,
  cardSpace,
  type Heading,
  HoverLine,
} from './card'

function Detail({ icon, children }: { icon: IconName; children: string }) {
  return (
    <p className="flex gap-2">
      <Icon name={icon} />
      <span className="min-w-0">{children}</span>
    </p>
  )
}

export function EventCard({
  event,
  heading: Title = 'h3',
  eager,
}: {
  event: Pick<EventSummary, 'slug' | 'title' | 'kind' | 'place' | 'startsAt' | 'endsAt' | 'cover'>
  heading?: Heading
  eager?: boolean
}) {
  return (
    <article className={cx(cardFrame, 'flex-col')}>
      <CardPicture picture={event.cover} eager={eager} />
      <div className={cx('grid grid-cols-1 gap-4', cardSpace)}>
        <div className="flex flex-wrap gap-4">
          <DateTile at={event.startsAt} />
          <div className="flex min-w-[min(7rem,100%)] flex-1 flex-col items-start gap-2">
            <Badge>{eventKinds[event.kind]}</Badge>
            <Title className="type-heading-md">
              <CardLink href={`/events/${event.slug}`}>{event.title}</CardLink>
            </Title>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2 type-body-sm text-muted">
          <Detail icon="schedule">{formatTimes(event.startsAt, event.endsAt)}</Detail>
          {event.place && <Detail icon="location-on">{event.place}</Detail>}
        </div>
      </div>
      <HoverLine />
    </article>
  )
}

export function EventRow({
  event,
  heading: Title = 'h3',
}: {
  event: Pick<EventSummary, 'slug' | 'title' | 'place' | 'startsAt' | 'endsAt'>
  heading?: Heading
}) {
  const details = [formatTimes(event.startsAt, event.endsAt), event.place].filter(Boolean)
  return (
    <article
      className={cx(
        cardBase,
        'group relative flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-default py-4 pr-1 transition-[background-color] duration-hover active:bg-quiet-hover active:duration-press',
      )}
    >
      <DateTile at={event.startsAt} tone="inverse" />
      <div className="grid min-w-[min(7rem,100%)] flex-1 grid-cols-1 gap-1">
        <Title className="type-heading-sm">
          <CardLink href={`/events/${event.slug}`} prefetch={false}>
            {event.title}
          </CardLink>
        </Title>
        <p className="type-body-sm text-muted">{details.join(', ')}</p>
      </div>
      <CardArrow large />
      <HoverLine className="-bottom-px h-0.5 duration-line" />
    </article>
  )
}
