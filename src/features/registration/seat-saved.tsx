import type { Route } from 'next'
import type { ReactNode } from 'react'
import { Yak } from '@/components/art/yak'
import { ButtonLink } from '@/components/button'
import { pages } from '@/components/layout/nav'
import { QrCode } from '@/components/qr-code'
import type { EventSummary } from '@/features/events/event'
import { DiscordButton } from '@/features/site/discord-button'
import { formatDay, formatTimes } from '@/lib/time'
import type { Registered } from './schema'
import { ordinal } from './sign-up-now'

/** The private link gives the place back without a question about who asks, so it goes nowhere else than here. */
export function SeatSaved({
  event,
  answer,
  discordUrl,
  calendar,
}: {
  event: Pick<EventSummary, 'title' | 'place' | 'startsAt' | 'endsAt'>
  answer: Extract<Registered, { cancelLink: string }>
  discordUrl: string
  calendar: ReactNode
}) {
  const { pathname, hash } = new URL(answer.cancelLink)
  return (
    <div className="grid grid-cols-1 gap-4">
      {answer.result === 'waiting' && <Yak pose="hello" className="w-35" />}
      <h2 className="type-heading-lg">
        {answer.result === 'seat'
          ? 'Your seat is saved'
          : `You are ${ordinal(answer.place)} in line`}
      </h2>
      {answer.result === 'seat' ? (
        <>
          <div className="grid justify-items-center gap-3 bg-brand p-6 text-center text-on-brand">
            <QrCode picture={answer.ticket} label="Your QR code" className="w-full max-w-48" />
            <p className="type-label-lg">Show this at the door</p>
            <p className="type-heading-md">{event.title}</p>
            <p>
              {formatDay(event.startsAt)}
              <br />
              {formatTimes(event.startsAt, event.endsAt)}
              {event.place && (
                <>
                  <br />
                  {event.place}
                </>
              )}
            </p>
            <p className="type-body-sm">We email this to you too</p>
          </div>
          {calendar}
        </>
      ) : (
        <p className="text-muted">
          When someone gives a seat back, the next in line gets it. We email you when it is your
          turn.
        </p>
      )}
      <DiscordButton href={discordUrl} />
      <div className="flex flex-wrap gap-2">
        {answer.result === 'waiting' && (
          <ButtonLink href={pages.events.href} variant="ghost" size="md">
            See other events
          </ButtonLink>
        )}
        <ButtonLink href={`${pathname}${hash}` as Route} variant="ghost" size="md">
          {answer.result === 'seat' ? 'Give my seat back' : 'Leave the waiting list'}
        </ButtonLink>
      </div>
    </div>
  )
}
