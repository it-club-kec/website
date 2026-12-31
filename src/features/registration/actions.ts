'use server'

import { addFromTick } from '@/features/contacts/add-from-tick'
import { publicAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { clearCache, tags } from '@/lib/cache'
import { must } from '@/lib/db/must'
import { cancelSeatLink, isLinkCode, ticketCode } from '@/lib/links'
import { qrPicture } from '@/lib/qr'
import { remindersLeft, type Reminder } from './reminders'
import {
  cancelSchema,
  registerSchema,
  remindSchema,
  type Cancelled,
  type Place,
  type Registered,
} from './schema'

type Answer = {
  result: Registered['result'] | 'cancelled' | 'not_found' | 'bad_request'
  public_id?: string
  link_version?: number
}
type Look = {
  event: string
  title: string
  state: 'seat' | 'waiting' | 'cancelled'
  full: boolean
  place: number | null
  reminders: Reminder[]
  starts_at: string
  cancelled: boolean
}

/** Open or full: both the page of the event and every list show it. */
function refresh(slug: string) {
  clearCache(tags.event(slug), tags.events())
}

export const registerForEvent = publicAction({
  name: 'event.register',
  input: registerSchema,
  limits: ({ email }, address) => [
    { key: `email:${email}`, max: 3, seconds: 60 },
    { key: `minute:${address}`, max: 200, seconds: 60 },
    { key: `hour:${address}`, max: 1000, seconds: 60 * 60 },
  ],
  run: async ({ values, db }): Promise<Registered> => {
    const { event, name, email, requestId, reminders } = values
    const answer = must(
      await db.rpc('take_seat', {
        p_request_id: requestId,
        p_event_slug: event,
        p_name: name,
        p_email: email,
        p_reminders: reminders,
      }),
    ) as Answer
    if (['seat', 'waiting', 'already'].includes(answer.result)) {
      await addFromTick(db, values, { source: 'event', note: event })
    }

    switch (answer.result) {
      case 'not_found':
        throw new ActionProblem('refused', 'This event is not on the site any more.')
      case 'bad_request':
        throw new ActionProblem('refused', 'Load the page again and try once more.')
      case 'cancelled':
        throw new ActionProblem(
          'refused',
          'You gave this place back. Load the page to sign up again.',
        )
      case 'full':
        // Only someone who saw an old page can get here, so make a new one.
        refresh(event)
        return { result: 'full' }
      case 'seat':
      case 'waiting': {
        const { public_id: id = '', link_version: version = 0 } = answer
        const now = must(await db.rpc('registration_look', { p_public_id: id })) as Look | null
        const cancelLink = cancelSeatLink({ id, version })
        if (answer.result === 'waiting') {
          return { result: 'waiting', place: now?.place ?? 1, cancelLink }
        }
        if (now?.full) refresh(event)
        return { result: 'seat', cancelLink, ticket: qrPicture(ticketCode({ id, version })) }
      }
      default:
        return { result: answer.result }
    }
  },
})

const badLink = 'This link does not work. Open the one in your newest email from us.'

/** For the ticket and the question on the page. It changes nothing, and a right code already proves who asks. */
export const placeOfLink = publicAction({
  name: 'event.look',
  input: cancelSchema,
  askHuman: false,
  limits: () => [],
  run: async ({ values: { id, version, code }, db }): Promise<Place> => {
    if (!isLinkCode('cancel-seat', { id, version }, code))
      throw new ActionProblem('refused', badLink)
    const now = must(await db.rpc('registration_look', { p_public_id: id })) as Look | null
    if (!now) throw new ActionProblem('refused', badLink)
    return {
      event: { slug: now.event, title: now.title },
      state: now.state,
      ticket: now.state === 'seat' ? qrPicture(ticketCode({ id, version })) : null,
      isCancelled: now.cancelled,
      reminders: { left: remindersLeft(now.starts_at, Date.now()), chosen: now.reminders },
    }
  },
})

export const chooseReminders = publicAction({
  name: 'event.remind',
  input: remindSchema,
  // A right code already proves who asks, and a repeat changes nothing.
  askHuman: false,
  limits: ({ id }) => [{ key: `place:${id}`, max: 20, seconds: 60 }],
  run: async ({ values: { id, version, code, reminders }, db }): Promise<Reminder[]> => {
    if (!isLinkCode('cancel-seat', { id, version }, code))
      throw new ActionProblem('refused', badLink)
    const result = must(
      await db.rpc('registration_remind', {
        p_public_id: id,
        p_link_version: version,
        p_reminders: reminders,
      }),
    )
    if (result !== 'saved') {
      throw new ActionProblem('refused', 'You have no place there now, or it has started.')
    }
    return reminders
  },
})

export const cancelRegistration = publicAction({
  name: 'event.cancel',
  input: cancelSchema,
  // Nobody can guess the code, so the loose limit of `publicAction` is enough.
  limits: () => [],
  run: async ({ values: { id, version, code }, db }): Promise<Cancelled> => {
    if (!isLinkCode('cancel-seat', { id, version }, code))
      throw new ActionProblem('refused', badLink)
    const result = must(
      await db.rpc('registration_cancel', { p_public_id: id, p_link_version: version }),
    ) as Cancelled['result'] | 'not_found'
    const now = must(await db.rpc('registration_look', { p_public_id: id })) as Look | null
    if (result === 'not_found' || !now) throw new ActionProblem('refused', badLink)
    if (result === 'cancelled') refresh(now.event)
    return { result, event: { slug: now.event, title: now.title } }
  },
})
