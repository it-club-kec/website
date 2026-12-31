import {
  registrationState,
  signUpCloses,
  type EventSummary,
  type RegistrationState,
} from '@/features/events/event'
import { formatMoment, formatTime, nepalDay } from '@/lib/time'

const day = 24 * 60 * 60 * 1000

/** "today, 17:00" instead of the date, when it is that near. */
function moment(at: number, now: number) {
  const iso = new Date(at).toISOString()
  if (nepalDay(at) === nepalDay(now)) return `today, ${formatTime(iso)}`
  if (nepalDay(at) === nepalDay(now + day)) return `tomorrow, ${formatTime(iso)}`
  return formatMoment(iso)
}

function timeLeft(milliseconds: number) {
  const minutes = Math.ceil(milliseconds / 60_000)
  const [count, unit] = minutes < 60 ? [minutes, 'minute'] : [Math.floor(minutes / 60), 'hour']
  return `${count} ${unit}${count === 1 ? '' : 's'} left`
}

const plurals = new Intl.PluralRules('en', { type: 'ordinal' })
const endings: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'st', two: 'nd', few: 'rd' }
/** 1st, 2nd, 3rd, 11th. */
export const ordinal = (place: number) => `${place}${endings[plurals.select(place)] ?? 'th'}`

export type SignUpNow = {
  state: RegistrationState
  label?: string
  title: string
  message: string
  canSend: boolean
}

/**
 * Everything the sign-up says and allows at this moment. `isOn` is the off switch of the site.
 * `told` is what the database answered after a press. It knows better than this page, which can be a minute old.
 */
export function signUpNow(
  event: Pick<EventSummary, 'startsAt' | 'endsAt' | 'registration' | 'cancelled'>,
  now: number,
  isOn = true,
  told?: 'full' | 'closed',
): SignUpNow {
  const { way, opensAt, closedByHand, seatLimit, waitingList } = event.registration
  const state = told ?? registrationState(event, now)
  const closes = signUpCloses(event)
  const nextOne = 'You can still join the next event.'
  const seats = seatLimit && seatLimit > 1 ? `${seatLimit} seats` : 'seats'

  if (event.cancelled && state !== 'over') {
    return {
      state: 'closed',
      label: 'Cancelled',
      title: 'This event is cancelled',
      message: event.cancelled.reason || 'We are sorry. See what else is coming.',
      canSend: false,
    }
  }
  switch (state) {
    case 'none':
      return { state, title: 'No sign-up needed', message: 'Just come by.', canSend: false }
    case 'over':
      return {
        state,
        title: 'This event is over',
        message: 'See what is coming next.',
        canSend: false,
      }
    case 'closed':
      return {
        state,
        title:
          told || closedByHand || now < closes
            ? 'Sign-up is closed'
            : `Closed ${moment(closes, now)}`,
        message: nextOne,
        canSend: false,
      }
    case 'opens-later':
      return {
        state,
        title: `Opens ${moment(Date.parse(opensAt ?? ''), now)}`,
        message: 'Come back then. The form opens here by itself.',
        canSend: false,
      }
  }
  if (!isOn) {
    return {
      state: 'closed',
      title: 'Sign-up is switched off',
      message: 'We had to stop it for a short time. Come back later.',
      canSend: false,
    }
  }
  if (state === 'full') {
    const canWait = waitingList && way === 'form' && !told
    return {
      state,
      title: `All ${seats} are taken`,
      message: canWait
        ? 'Join the waiting list. If a seat opens, we email you.'
        : 'If someone gives a seat back, you can sign up here again.',
      canSend: canWait,
    }
  }
  return {
    state,
    label: state === 'closes-soon' ? timeLeft(closes - now) : undefined,
    title: `Closes ${moment(closes, now)}`,
    message:
      state === 'open' && seatLimit
        ? `Or when all ${seats} are taken.`
        : way === 'google'
          ? 'After that the link to the form is gone.'
          : 'After that the form closes by itself.',
    canSend: true,
  }
}
