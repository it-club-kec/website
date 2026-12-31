import type { Route } from 'next'
import Link from 'next/link'
import { Icon } from '@/components/icon'
import type { IconName } from '@/components/icon-names'
import { Mark } from '@/components/layout/logo'
import { cx } from '@/lib/cx'
import { formatShortDay } from '@/lib/time'
import type { Arena, ArenaEvent } from './arena'

export const arenaLooks: Record<Arena, { icon: IconName; box: string; art: string; dot: string }> =
  {
    hackathon: {
      icon: 'rocket-launch',
      box: 'bg-brand',
      art: 'fill-(--kec-volt-500)',
      dot: 'bg-brand',
    },
    ctf: {
      icon: 'security',
      box: 'bg-accent',
      art: 'fill-(--kec-bg-brand)',
      dot: 'bg-inverse',
    },
    games: {
      icon: 'trophy',
      box: 'bg-warm',
      art: 'fill-(--kec-ember-600)',
      dot: 'bg-warm',
    },
  }

export function ArenaCard({ event }: { event: ArenaEvent }) {
  const { icon, box, art } = arenaLooks[event.arena]
  return (
    <Link
      href={`/dristi/${event.arena}` as Route}
      prefetch={false}
      data-theme="light"
      className={cx(
        'group relative flex min-h-70 flex-col justify-between gap-8 overflow-clip p-6 text-on-brand desktop:min-h-100',
        box,
      )}
    >
      <Mark
        main={art}
        accent={art}
        className="pointer-events-none absolute -top-5 -right-35 w-90 transition-[translate] duration-card motion-safe:group-hover:-translate-x-4 desktop:-right-30"
      />
      <Icon name={icon} className="relative size-12" />
      <div className="relative grid grid-cols-1 gap-1">
        <p className="type-label-lg">{formatShortDay(event.startsAt)}</p>
        <h3 className="type-heading-xl wrap-anywhere">{event.title}</h3>
        <p className="flex items-end justify-between gap-4 type-body-md">
          <span className="min-w-0">{event.summary}</span>
          <Icon
            name="arrow-forward"
            size="lg"
            className="transition-[translate] duration-line motion-safe:group-hover:translate-x-1"
          />
        </p>
      </div>
    </Link>
  )
}
