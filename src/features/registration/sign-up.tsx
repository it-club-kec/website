'use client'

import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Alert } from '@/components/alert'
import { Button, ButtonLink } from '@/components/button'
import { RegistrationStatus } from '@/components/cards/registration-status'
import { Field } from '@/components/field'
import { Form } from '@/components/form'
import { HumanCheck } from '@/components/human-check'
import { pages } from '@/components/layout/nav'
import { TextLink } from '@/components/link'
import { ProgressBar } from '@/components/progress-bar'
import { NewsTick } from '@/features/contacts/news-tick'
import { registrationChanges, type EventSummary } from '@/features/events/event'
import { useNow } from '@/lib/use-now'
import { registerForEvent } from './actions'
import { ReminderChoice } from './reminder-choice'
import { remindersLeft } from './reminders'
import type { Registered } from './schema'
import type { SeatSaved } from './seat-saved'
import { signUpNow } from './sign-up-now'

type Props = {
  event: Pick<
    EventSummary,
    'slug' | 'title' | 'place' | 'startsAt' | 'endsAt' | 'registration' | 'cancelled'
  >
  /** The off switch of the whole site. */
  isOn: boolean
  madeAt: number
  discordUrl: string
  /** Date, time and place. After a sign-up the answer takes their room. */
  facts: ReactNode
  calendar: ReactNode
}

/**
 * React keeps a page that was left. Coming here through a link starts again with an empty form, so the next
 * person at the same computer never sees someone's seat. Going back in the browser still shows it.
 */
export function SignUp(props: Props) {
  return <Panel key={useRouter().bfcacheId} {...props} />
}

function Panel({ event, isOn, madeAt, discordUrl, facts, calendar }: Props) {
  const { slug, registration } = event
  const now = useNow(madeAt, registrationChanges(event))
  const [answer, setAnswer] = useState<Registered | null>(null)
  const [Saved, setSaved] = useState<typeof SeatSaved | null>(null)
  // It comes while people type. Most visitors only read, and never need it.
  const loadSaved = () =>
    import('./seat-saved').then(
      (file) => setSaved(() => file.SeatSaved),
      () => {},
    )
  const news = useRef<HTMLDivElement>(null)
  const isTyping = useRef(false)
  useEffect(() => {
    if (!answer) return
    isTyping.current = false
    news.current?.focus()
  }, [answer])

  const told = answer?.result === 'full' || answer?.result === 'closed' ? answer.result : undefined
  const { state, label, title, message, canSend } = signUpNow(event, now, isOn, told)
  useEffect(() => {
    // The form went away with the focus in it, and a screen reader would say nothing.
    if (!canSend && isTyping.current) news.current?.focus()
  }, [canSend])

  if (answer?.result === 'seat' || answer?.result === 'waiting') {
    return (
      <div ref={news} tabIndex={-1} className="outline-none">
        {Saved ? (
          <Saved event={event} answer={answer} discordUrl={discordUrl} calendar={calendar} />
        ) : (
          <Alert
            title={answer.result === 'seat' ? 'Your seat is saved' : 'You are on the waiting list'}
          >
            We email the details to you.
          </Alert>
        )}
      </div>
    )
  }

  const { way, googleFormUrl, seatLimit, seatsTaken } = registration
  const seatsLeft = seatLimit ? seatLimit - seatsTaken : 0
  const isPast = state === 'closed' || state === 'over'

  return (
    <>
      {facts}
      <div ref={news} tabIndex={-1} className="grid grid-cols-1 gap-6 outline-none">
        {state === 'none' ? (
          <p>
            {title}. {message}
          </p>
        ) : (
          <RegistrationStatus state={state} label={label} title={title} message={message} />
        )}
        {answer?.result === 'already' && (
          <Alert title="Check your inbox" live>
            Look in the spam folder too. Nothing there after a day?{' '}
            <TextLink look="inline" href={pages.contact.href}>
              Write to us
            </TextLink>
            .
          </Alert>
        )}
        {answer?.result === 'not_open' && (
          <Alert tone="warning" title="Sign-up is not open yet" live>
            Load the page again in a minute, then send the form once more.
          </Alert>
        )}
      </div>
      {seatLimit && (canSend || state === 'full') && (
        <ProgressBar
          label={
            seatsLeft > 0
              ? `${seatsLeft} ${seatsLeft === 1 ? 'seat' : 'seats'} left`
              : 'All seats are taken'
          }
          value={Math.min(seatsTaken, seatLimit)}
          max={seatLimit}
          text={`${Math.min(seatsTaken, seatLimit)} of ${seatLimit}`}
        />
      )}
      {canSend && way === 'form' && (
        <div
          onFocus={() => {
            isTyping.current = true
            if (!Saved) void loadSaved()
          }}
          // Another window takes the focus too, but this page gives it back to the same field later.
          onBlur={({ target }) => (isTyping.current = target === document.activeElement)}
        >
          <Form
            action={registerForEvent}
            onDone={(data) => {
              setAnswer(data)
              if (!Saved) void loadSaved()
            }}
            requestId
            extra={{ event: slug }}
            submit={state === 'full' ? 'Join the waiting list' : 'Save my seat'}
            submitIcon="arrow-forward"
          >
            <Field
              label="Full name"
              name="name"
              placeholder="As on your college ID"
              autoComplete="name"
              maxLength={80}
              required
            />
            <Field
              label="College email"
              name="email"
              type="email"
              placeholder="name@college.edu"
              autoComplete="email"
              maxLength={254}
              required
            />
            <ReminderChoice left={remindersLeft(event.startsAt, now)} chosen={['1d']} />
            <NewsTick />
            <HumanCheck />
          </Form>
        </div>
      )}
      {canSend && way === 'google' && <GoogleForm href={googleFormUrl} />}
      {(isPast || (state === 'full' && !canSend)) && (
        <ButtonLink href={pages.events.href} variant="secondary" iconAfter="arrow-forward">
          See other events
        </ButtonLink>
      )}
      {!isPast && state !== 'full' && calendar}
    </>
  )
}

function GoogleForm({ href }: { href: string | null }) {
  if (!href) {
    return (
      <>
        <p className="text-muted">The form opens in a minute. Load the page again then.</p>
        <Button disabled>Fill in the form</Button>
      </>
    )
  }
  return (
    <>
      <p className="text-muted">A Google Form opens in a new tab.</p>
      <ButtonLink
        href={href as Route}
        target="_blank"
        rel="noopener noreferrer"
        iconAfter="open-in-new"
      >
        Fill in the form
      </ButtonLink>
    </>
  )
}
