'use client'

import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useEffect, type ReactNode } from 'react'
import { ButtonLink } from '@/components/button'
import { AnyLink } from '@/components/cards/any-link'
import { LiveBadge } from '@/components/cards/live-badge'
import { registrationChanges, registrationState } from '@/features/events/event'
import { cx } from '@/lib/cx'
import { formatDay, formatMoment } from '@/lib/time'
import { useNow } from '@/lib/use-now'
import { arenaNames, type ArenaEvent } from './arena'
import { CountOrWords } from './countdown'
import { canRegister } from './registration'
import motion from './dristi.module.css'
import { countOf, type CountSettings } from './edition'
import { Eye } from './eye'
import { Opening } from './opening'
import type { Coming } from './queries'
import { festivalMoments, festivalStage } from './stage'
import { list } from './words'

const headline =
  'w-full wrap-anywhere tracking-[-0.01em] [font:700_min(16.5vw,9rem)/1.08_var(--font-display)] tablet:[font:700_min(18.75vw,9rem)/1.08_var(--font-display)]'

type Festival = {
  name: string
  isSecret: boolean
  countdown: CountSettings
  summary: string
  startsAt: string
  endsAt: string
}

function Hero({ name, line, children }: { name: string; line: string; children: ReactNode }) {
  return (
    <section
      data-theme="dark"
      className="overflow-clip border-b border-default bg-canvas text-default"
    >
      <Opening />
      <div className="page-width flex flex-col items-center gap-8 pt-(--kec-layout-section) pb-14 text-center tablet:gap-10 desktop:pb-16">
        <Eye className="w-75 max-w-full tablet:w-115 desktop:w-160" />
        <h1 className={cx(headline, motion.headline)}>{name}</h1>
        <div className={cx('flex w-full flex-col items-center gap-8 tablet:gap-10', motion.words)}>
          <p className="max-w-160 type-body-lg text-muted">{line}</p>
          {children}
        </div>
      </div>
    </section>
  )
}

const ownLine = 'Many clubs of KEC, one festival.'

const WhatIsIt = () => (
  <ButtonLink href="#about" variant="secondary">
    What is Dristi?
  </ButtonLink>
)

const JoinDiscord = ({ href }: { href: string }) => (
  <AnyLink as={ButtonLink} href={href}>
    Join Discord for the fastest updates
  </AnyLink>
)

/** A page that was made before the secret festival opened holds nothing of it, so it asks for a new one. */
function Arriving() {
  const { refresh } = useRouter()
  useEffect(() => {
    const timer = setInterval(refresh, 15_000)
    return () => clearInterval(timer)
  }, [refresh])
  return <p className="text-muted">The events show here in a moment.</p>
}

/** Nobody knows if or when the next one is, so nothing here promises it. */
export const ComingHero = ({ coming, discordUrl }: { coming: Coming; discordUrl: string }) => (
  <Hero name={coming.name} line={coming.line || ownLine}>
    <Actions>
      <JoinDiscord href={discordUrl} />
      <WhatIsIt />
    </Actions>
  </Hero>
)

export function FestivalHero({
  festival,
  ...rest
}: {
  festival: Festival
  arenas: ArenaEvent[]
  hasPlan: boolean
  discordUrl: string
  madeAt: number
}) {
  return (
    <Hero name={festival.name} line={festival.isSecret ? ownLine : festival.summary}>
      <Now festival={festival} {...rest} />
    </Hero>
  )
}

function Now({
  festival,
  arenas,
  hasPlan,
  discordUrl,
  madeAt,
}: {
  festival: Festival
  arenas: ArenaEvent[]
  hasPlan: boolean
  discordUrl: string
  madeAt: number
}) {
  const { countdown } = festival
  const now = useNow(madeAt, [
    ...(countdown.to ? [Date.parse(countdown.to)] : []),
    ...festivalMoments({ ...festival, arenas }),
    ...arenas.flatMap(registrationChanges),
  ])
  const stage = festivalStage({ ...festival, arenas }, now)
  const count = countOf(countdown, { ...festival, arenas }, now)
  const counting = count && <CountOrWords count={count} madeAt={madeAt} isPrebuilt />
  const open = arenas.some((arena) => canRegister(registrationState(arena, now)))
  const register = open && (
    <ButtonLink
      href="/dristi/register"
      prefetch={false}
      variant={stage.is === 'before' ? 'primary' : 'secondary'}
      iconAfter={stage.is === 'before' ? 'arrow-forward' : undefined}
    >
      Register a team
    </ButtonLink>
  )

  if (stage.is === 'before') {
    return (
      <>
        {counting}
        {!(count && 'to' in count) && (
          <p className="type-heading-md">
            It starts on {formatDay(new Date(stage.startsAt).toISOString())}
          </p>
        )}
        <Actions>
          {register}
          {festival.isSecret && <JoinDiscord href={discordUrl} />}
          {hasPlan && (
            <ButtonLink href="#plan" variant="secondary">
              See the plan
            </ButtonLink>
          )}
          <WhatIsIt />
        </Actions>
      </>
    )
  }

  if (festival.isSecret) {
    return (
      <>
        {counting}
        <Arriving />
      </>
    )
  }

  const boards = (
    <ButtonLink href="#boards" variant="secondary">
      See the boards
    </ButtonLink>
  )
  if (stage.is === 'over') {
    return (
      <>
        <p className="type-heading-md">
          It ended on {formatDay(new Date(stage.endsAt).toISOString())}
        </p>
        <Actions>{boards}</Actions>
      </>
    )
  }

  const { day, now: running, next } = stage
  const [first] = running
  const names = list(running.map(({ arena }) => arenaNames[arena]))
  return (
    <>
      {counting}
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
        <LiveBadge>Day {day}</LiveBadge>
        <p className="type-heading-md">
          {first
            ? `${names} ${running.length > 1 || first.arena === 'games' ? 'are' : 'is'} on now`
            : next
              ? `Next: ${arenaNames[next.arena]}, ${formatMoment(next.startsAt)}`
              : 'All events are over'}
        </p>
      </div>
      <Actions>
        {first && (
          <ButtonLink
            href={`/dristi/${first.arena}` as Route}
            prefetch={false}
            iconAfter="arrow-forward"
          >
            Watch the {arenaNames[first.arena]}
          </ButtonLink>
        )}
        {register || boards}
      </Actions>
    </>
  )
}

const Actions = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap justify-center gap-4">{children}</div>
)
