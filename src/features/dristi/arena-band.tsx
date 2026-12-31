'use client'

import type { ReactNode } from 'react'
import { ButtonLink } from '@/components/button'
import { LiveBadge } from '@/components/cards/live-badge'
import { Mark } from '@/components/layout/logo'
import { cx } from '@/lib/cx'
import { formatShortDay } from '@/lib/time'
import { addressesOf, type ArenaEvent } from './arena'
import { arenaLooks } from './arena-card'
import type { ArenaStage } from './stage'

export type Fact = { number: ReactNode; label: string }

/** The colored top of an arena page. `facts` are the large numbers, shown from the start on. */
export function ArenaBand({
  event,
  stage,
  isOpen,
  isFull,
  facts,
}: {
  event: ArenaEvent
  stage: ArenaStage
  isOpen: boolean
  isFull: boolean
  facts: Fact[]
}) {
  const { box, art } = arenaLooks[event.arena]
  const badge = {
    before: `Starts ${formatShortDay(event.startsAt)}`,
    on: 'Live',
    over: `Ended ${formatShortDay(event.endsAt)}`,
  }
  return (
    <section data-theme="light" className={cx('relative overflow-clip text-on-brand', box)}>
      <Mark
        main={art}
        accent="fill-neutral-900"
        className="pointer-events-none absolute -top-10 -right-3 w-60 max-tablet:hidden desktop:-right-10 desktop:w-115"
      />
      <div className="relative page-width flex flex-col items-start gap-6 py-16">
        <LiveBadge>{badge[stage]}</LiveBadge>
        <h1 className="w-full type-display-xl wrap-anywhere tablet:max-w-120 desktop:max-w-215">
          {event.title}
        </h1>
        <p className="max-w-140 type-body-lg tablet:max-w-100 desktop:max-w-140">{event.summary}</p>
        {stage !== 'before' && (
          <dl className="flex flex-wrap gap-x-6 gap-y-4 tablet:gap-x-12">
            {facts.map(({ number, label }) => (
              <div key={label} className="flex flex-col-reverse">
                <dt>{label}</dt>
                <dd className="type-heading-lg tabular-nums">{number}</dd>
              </div>
            ))}
          </dl>
        )}
        {isOpen && (
          <ButtonLink href={addressesOf(event).register} prefetch={false} iconAfter="arrow-forward">
            Register a team
          </ButtonLink>
        )}
        {isFull && <p className="type-label-lg">All places are taken.</p>}
      </div>
    </section>
  )
}
