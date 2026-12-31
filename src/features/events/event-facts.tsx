import { Icon } from '@/components/icon'
import type { IconName } from '@/components/icon-names'
import { formatDay, formatTimes } from '@/lib/time'
import type { EventSummary } from './event'

/** Date, time and place in large letters. */
export function EventFacts({
  startsAt,
  endsAt,
  place,
}: Pick<EventSummary, 'startsAt' | 'endsAt' | 'place'>) {
  return (
    <ul className="grid grid-cols-1 gap-6">
      <Fact icon="event" label="Date" value={formatDay(startsAt)} />
      <Fact icon="schedule" label="Time" value={formatTimes(startsAt, endsAt)} />
      {place && <Fact icon="location-on" label="Place" value={place} />}
    </ul>
  )
}

function Fact({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <li className="flex items-center gap-6">
      <Icon name={icon} className="size-8.5 text-accent tablet:size-10.5 desktop:size-13.5" />
      <div className="min-w-0">
        <p className="type-body-lg text-muted">{label}</p>
        <p className="type-heading-lg">{value}</p>
      </div>
    </li>
  )
}
