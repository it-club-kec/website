'use client'

import type { Route } from 'next'
import { lazy, Suspense } from 'react'
import { Yak } from '@/components/art/yak'
import { ButtonLink } from '@/components/button'
import { pages } from '@/components/layout/nav'
import { StateMessage } from '@/components/layout/state-message'
import { QrCode } from '@/components/qr-code'
import { useLinkKey } from '@/lib/private-link'
import type { Place } from './schema'
import { usePlace } from './use-place'

// Comes after the QR code. If it cannot load, the code is still there.
const TicketReminders = lazy(() =>
  import('./ticket-reminders').then(
    (file) => ({ default: file.TicketReminders }),
    () => ({ default: () => null }),
  ),
)
const Reminders = (reminders: Place['reminders']) => (
  <Suspense fallback={null}>
    <TicketReminders {...reminders} />
  </Suspense>
)

const without = {
  waiting: {
    title: 'You are on the waiting list',
    text: 'You get your QR code when a seat is yours. We email you then.',
  },
  cancelled: {
    title: 'You gave this place back',
    text: 'Changed your mind? Sign up again on the page of the event.',
  },
}

/** The QR code for the door, behind the link in our emails. */
export function Ticket() {
  return <Code key={useLinkKey()} />
}

function Code() {
  const answer = usePlace()
  if (!answer) {
    return (
      <StateMessage
        size="page"
        title="Your QR code"
        text="One moment."
        art={<Yak pose="search" />}
      />
    )
  }
  const { data: place, message = '' } = answer
  if (!place) {
    return (
      <StateMessage
        size="page"
        title="We cannot show your QR code"
        text={`${message} You can also say your name at the door.`}
        art={<Yak pose="expired" />}
        live="urgent"
      >
        <ButtonLink href={pages.events.href}>See the events</ButtonLink>
      </StateMessage>
    )
  }
  const { event, state, ticket, isCancelled } = place
  const toEvent = (
    <ButtonLink href={`/events/${event.slug}` as Route} variant="secondary">
      See the event
    </ButtonLink>
  )
  if (isCancelled) {
    return (
      <StateMessage
        size="page"
        title="This event is cancelled"
        text={`We are sorry. “${event.title}” does not take place.`}
        art={<Yak pose="sleep" />}
        live="polite"
      >
        {toEvent}
      </StateMessage>
    )
  }
  if (!ticket) {
    const { title, text } = without[state === 'waiting' ? 'waiting' : 'cancelled']
    return (
      <StateMessage size="page" title={title} text={text} art={<Yak pose="slow" />} live="polite">
        {toEvent}
        {state === 'waiting' && <Reminders {...place.reminders} />}
      </StateMessage>
    )
  }
  return (
    <StateMessage
      size="page"
      title="Show this at the door"
      text={`Your seat at “${event.title}”. No internet there? Take a picture of it now.`}
      live="polite"
    >
      <div className="flex w-full justify-center">
        <QrCode picture={ticket} label="Your QR code" className="w-72 max-w-full" />
      </div>
      {toEvent}
      <ButtonLink href={`/cancel-seat${location.hash}` as Route} variant="ghost">
        Give my seat back
      </ButtonLink>
      <Reminders {...place.reminders} />
    </StateMessage>
  )
}
