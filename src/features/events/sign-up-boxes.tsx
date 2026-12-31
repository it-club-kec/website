'use client'

import { Alert } from '@/components/alert'
import { Badge } from '@/components/badge'
import { Button } from '@/components/button'
import { registrationStates, RegistrationStatus } from '@/components/cards/registration-status'
import { Box } from '@/components/dashboard/box'
import { ProgressBar } from '@/components/progress-bar'
import { useToast } from '@/components/toast'
import { signUpNow } from '@/features/registration/sign-up-now'
import { amount, formatIn, formatMoment } from '@/lib/time'
import { useAction } from '@/lib/use-action'
import { useNow } from '@/lib/use-now'
import { closeSignUp } from './actions'
import {
  registrationChanges,
  signUpCloses,
  type EventSummary,
  type RegistrationState,
} from './event'

type Timed = Pick<EventSummary, 'startsAt' | 'endsAt' | 'registration'>

/** What happens next without anybody doing something. */
export function nextByItself(event: Timed, state: RegistrationState, now: number) {
  const { opensAt, closedByHand, seatLimit, seatsTaken, way } = event.registration
  const closes = new Date(signUpCloses(event)).toISOString()
  const left = way === 'form' && seatLimit !== null ? seatLimit - seatsTaken : 0
  switch (state) {
    case 'none':
      return 'Nobody has to sign up for this event.'
    case 'over':
      return 'The event is over.'
    case 'opens-later':
      return `Opens by itself on ${formatMoment(opensAt ?? closes)}.`
    case 'full':
      return `Opens again when someone gives a seat back. Closes by itself ${formatIn(closes, now)}.`
    case 'closed':
      if (now >= Date.parse(event.startsAt)) return 'Sign-up ends when the event starts.'
      return closedByHand && now < Date.parse(closes)
        ? 'Closed by hand.'
        : `Closed by itself on ${formatMoment(closes)}. To open it again, choose a later time and save.`
    default:
      return `Closes by itself ${formatIn(closes, now)}${left > 0 ? `, or after ${amount(left, 'more person', 'more people')}` : ''}.`
  }
}

/** Shows what is saved, not what stands in the form. */
export function SignUpBoxes({
  event,
  id,
  isPublished,
  isOn,
  waiting,
  madeAt,
}: {
  event: Timed
  id: number
  isPublished: boolean
  /** The off switch of the whole site. */
  isOn: boolean
  waiting: number
  madeAt: number
}) {
  const say = useToast()
  const now = useNow(madeAt, registrationChanges(event))
  const { run, pending, message } = useAction(closeSignUp, () =>
    say({ message: closedByHand ? 'Sign-up is open again' : 'Sign-up is closed' }),
  )
  const { way, closedByHand, seatLimit, seatsTaken } = event.registration
  const sign = signUpNow(event, now, isOn)
  const { state } = sign
  const canClose =
    state === 'open' || state === 'closes-soon' || state === 'full' || state === 'opens-later'
  const canOpen = closedByHand && now < signUpCloses(event)
  const badge = state === 'none' ? null : registrationStates[state]
  return (
    <>
      <Box
        title="Right now"
        data-tour="sign-up-now"
        side={badge && <Badge tone={badge.tone}>{badge.label}</Badge>}
      >
        {way === 'form' &&
          (seatLimit === null ? (
            <p>{amount(seatsTaken, 'person', 'people')} signed up. There is no limit.</p>
          ) : (
            <ProgressBar
              label="Signed up"
              value={seatsTaken}
              max={seatLimit}
              text={`${seatsTaken} of ${seatLimit}`}
            />
          ))}
        {waiting > 0 && <p>{amount(waiting, 'person waits', 'people wait')} for a seat.</p>}
        <p className="type-body-sm text-muted">{nextByItself(event, state, now)}</p>
        {!isPublished && (
          <p className="type-body-sm text-muted">
            The event is a draft, so nobody can see this yet.
          </p>
        )}
        {!isOn && way !== 'none' && (
          <Alert tone="warning" title="Sign-up is switched off for the whole website">
            An admin can switch it on again under Pages and links.
          </Alert>
        )}
        {(canClose || canOpen) && way !== 'none' && (
          <Button
            variant="secondary"
            size="md"
            loading={pending}
            onClick={() => run({ id, closed: !closedByHand })}
            className="justify-self-start"
          >
            {closedByHand ? 'Open again' : 'Close now'}
          </Button>
        )}
        {message && <Alert tone="danger" title={message} live />}
      </Box>
      <Box title="What people see">
        {state === 'none' ? (
          <p>
            {sign.title}. {sign.message}
          </p>
        ) : (
          <RegistrationStatus
            state={state}
            label={sign.label}
            title={sign.title}
            message={sign.message}
          />
        )}
      </Box>
    </>
  )
}
