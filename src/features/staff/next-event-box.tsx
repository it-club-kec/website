import type { Route } from 'next'
import { Badge } from '@/components/badge'
import { ButtonLink } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { ProgressBar } from '@/components/progress-bar'
import type { EventSummary } from '@/features/events/event'
import { formatMoment, nepalDay } from '@/lib/time'

function when({ startsAt }: EventSummary, now: number) {
  const starts = Date.parse(startsAt)
  if (starts <= now) return 'On now'
  const days = (Date.parse(nepalDay(starts)) - Date.parse(nepalDay(now))) / 86_400_000
  if (days < 1) return 'Today'
  return days === 1 ? 'Tomorrow' : `In ${days} days`
}

export function NextEventBox({ event, now }: { event?: EventSummary; now: number }) {
  if (!event) {
    return (
      <Box title="Next event">
        <p className="type-body-md text-muted">No event is planned.</p>
      </Box>
    )
  }
  const { seatLimit, seatsTaken } = event.registration
  return (
    <Box title="Next event" side={<Badge tone="brand">{when(event, now)}</Badge>}>
      <div className="grid gap-1 wrap-anywhere">
        <h3 className="type-heading-md">{event.title}</h3>
        <p className="type-body-sm text-muted">
          {[formatMoment(event.startsAt), event.place].filter(Boolean).join(', ')}
        </p>
      </div>
      {seatLimit !== null && (
        <ProgressBar
          label="Seats taken"
          value={seatsTaken}
          max={seatLimit}
          text={`${seatsTaken} of ${seatLimit}`}
        />
      )}
      <ButtonLink
        href={`/dashboard/events/${event.slug}` as Route}
        prefetch={false}
        variant="secondary"
        size="md"
        className="justify-self-start"
      >
        Open the event
      </ButtonLink>
    </Box>
  )
}
