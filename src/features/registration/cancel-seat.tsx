'use client'

import type { Route } from 'next'
import { useState } from 'react'
import { Yak } from '@/components/art/yak'
import { ButtonLink } from '@/components/button'
import { Form } from '@/components/form'
import { HumanCheck } from '@/components/human-check'
import { pages } from '@/components/layout/nav'
import { StateMessage } from '@/components/layout/state-message'
import { QrCode } from '@/components/qr-code'
import { takeFocus } from '@/features/site/sent'
import { useLinkKey, withLink } from '@/lib/private-link'
import { cancelRegistration } from './actions'
import type { Cancelled } from './schema'
import { usePlace } from './use-place'

const answers: Record<Cancelled['result'], { title: string; text: (event: string) => string }> = {
  cancelled: {
    title: 'Thank you for telling us',
    text: (event) =>
      `You have no place at “${event}” any more. Changed your mind? Sign up again on its page.`,
  },
  already: {
    title: 'You gave this place back before',
    text: (event) => `If you signed up again for “${event}”, your new place is safe.`,
  },
  started: {
    title: 'This event has already started',
    text: (event) =>
      `It is too late to give your place at “${event}” back. You do not have to do anything.`,
  },
}

export function CancelSeat() {
  return <Question key={useLinkKey()} />
}

/** Nothing happens before the button is pressed, because mail programs open links by themselves. */
function Question() {
  const [answer, setAnswer] = useState<Cancelled | null>(null)
  // Only a help. Without it the question still works.
  const place = usePlace()?.data

  if (answer) {
    const { result, event } = answer
    return (
      <div ref={takeFocus} tabIndex={-1} className="outline-none">
        <StateMessage
          size="page"
          art={<Yak pose="hello" className="mx-auto w-[74%]" />}
          title={answers[result].title}
          text={answers[result].text(event.title)}
        >
          <ButtonLink href={pages.events.href}>See other events</ButtonLink>
          <ButtonLink href={`/events/${event.slug}` as Route} variant="secondary">
            Back to this event
          </ButtonLink>
        </StateMessage>
      </div>
    )
  }
  return (
    <StateMessage
      size="page"
      art={<Yak pose="sleep" />}
      title="Give your place back?"
      text={`${place ? `Your place at “${place.event.title}” goes to someone else.` : 'Someone else gets it.'} You can sign up again later if there is still room.`}
    >
      <div className="grid w-80 max-w-full gap-6">
        <Form action={withLink(cancelRegistration)} onDone={setAnswer} submit="Give my place back">
          <HumanCheck />
        </Form>
        {place?.ticket && (
          <div className="grid justify-items-center gap-4 border-t border-default pt-6">
            <p>Are you coming? Then keep your place and show this at the door.</p>
            <QrCode picture={place.ticket} label="Your QR code" className="w-full max-w-48" />
          </div>
        )}
      </div>
    </StateMessage>
  )
}
