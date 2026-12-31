'use server'

import { randomUUID } from 'node:crypto'
import { refresh } from 'next/cache'
import { logInAgain } from '@/features/account/login-server'
import { showNow } from '@/features/events/show-now'
import { eventForStaff } from '@/features/events/staff'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { DatabaseError, must } from '@/lib/db/must'
import { peopleList } from '@/lib/db/people-list'
import { sendEmail } from '@/lib/email/send'
import { eventLetter } from '@/lib/email/templates'
import { siteLink } from '@/lib/links'
import { spreadsheet } from '@/lib/spreadsheet'
import { formatTime, nepalDay } from '@/lib/time'
import { addSchema, downloadSchema, removeSchema, testSchema, writeSchema } from './staff-schema'

async function eventNow(id: number) {
  const event = await eventForStaff(id)
  if (!event) throw new ActionProblem('refused', 'This event is in the trash.')
  return event
}

const answers = {
  full: 'All seats are taken. Raise the number of seats on the Registration page first.',
  already: 'This email is on the list already.',
}

export const addPerson = staffAction({
  name: 'people.add',
  right: 'events',
  input: addSchema,
  run: async ({ values: { event: id, requestId, name, email }, db }) => {
    const event = await eventNow(id)
    if (!event.isPublished) {
      throw new ActionProblem('refused', 'Publish the event first. Then you can add people.')
    }
    const answer = must(
      await db.rpc('registration_add', {
        p_request_id: requestId,
        p_event: id,
        p_name: name,
        p_email: email,
      }),
    )
    if (answer === 'already')
      throw new ActionProblem('invalid', undefined, { email: answers.already })
    if (answer !== 'seat') throw new ActionProblem('refused', answers.full)
    showNow(event.slug)
  },
})

/** The seat goes to the next person who waits, as if they had given it up themselves. */
export const removePerson = staffAction({
  name: 'people.remove',
  right: 'events',
  input: removeSchema,
  run: async ({ values: { id, event }, db }) => {
    const { slug } = await eventNow(event)
    const person = must(
      await db.from('registrations').select('id').match({ id, event_id: event }).maybeSingle(),
    )
    if (!person) throw new ActionProblem('refused', 'This person is not on this list any more.')
    must(await db.rpc('registrations_cancel_many', { p_ids: [id] }))
    showNow(slug)
  },
})

export const writeToPeople = staffAction({
  name: 'people.write',
  right: 'events',
  input: writeSchema,
  limit: { max: 10, seconds: 10 * 60 },
  run: async ({ values: { requestId, event, to, subject, message }, db }) => {
    try {
      const people = must(
        await db.rpc('event_write', {
          p_request_id: requestId,
          p_event: event,
          p_audience: to,
          p_subject: subject,
          p_body: message,
        }),
      )
      refresh()
      return { people }
    } catch (error) {
      if (error instanceof DatabaseError && error.message === 'nobody') {
        throw new ActionProblem('invalid', undefined, { to: 'There is nobody in this group.' })
      }
      throw error
    }
  },
})

/** The same email, only to the person who asks for it. */
export const sendTest = staffAction({
  name: 'people.write_test',
  right: 'events',
  input: testSchema,
  limit: { max: 5, seconds: 10 * 60 },
  run: async ({ values: { event: id, subject, message }, staff }) => {
    const { title, slug } = await eventNow(id)
    const { result, note } = await sendEmail({
      key: `event_letter_test/${randomUUID()}/1`,
      kind: 'event_letter_test',
      to: staff.email,
      content: eventLetter({
        name: staff.name,
        title,
        subject,
        body: message,
        links: { event: siteLink(`/events/${slug}`), cancel: siteLink('/cancel-seat') },
      }),
      group: 'bulk',
      lastTry: true,
    })
    // The one thing that ends an email without sending it.
    if (result === 'done' && note) {
      throw new ActionProblem(
        'refused',
        'Your address is blocked, because an earlier email came back or was marked as spam.',
      )
    }
    if (result !== 'done') {
      throw new ActionProblem('refused', 'The test could not be sent now. Try again later.')
    }
    return { email: staff.email }
  },
})

const stateWords: Record<string, string> = {
  seat: 'Coming',
  waiting: 'Waiting',
  cancelled: 'Cancelled',
}

/** A spreadsheet reads and sorts this as a date. */
const cellMoment = (at: string) => `${nepalDay(Date.parse(at))} ${formatTime(at)}`

/** Never as an address to open: the file holds names and emails, so it needs the password each time. */
export const downloadPeople = staffAction({
  name: 'people.download',
  right: 'events',
  input: downloadSchema,
  limit: { max: 10, seconds: 10 * 60 },
  run: async ({ values: { event: id, password }, staff }) => {
    const { slug } = await eventNow(id)
    const { auth } = await logInAgain(staff.email, password, 'password')
    await auth.signOut({ scope: 'local' })
    const people = await peopleList(staff.userId, id)
    const rows = people.map((person) => [
      person.name,
      person.email,
      stateWords[person.state] ?? person.state,
      cellMoment(person.signed_up_at),
      person.came_at ? cellMoment(person.came_at) : '',
    ])
    return {
      name: `${slug}-people-${nepalDay(Date.now())}.csv`,
      text: spreadsheet([['Name', 'Email', 'Status', 'Signed up', 'Came at'], ...rows]),
    }
  },
})
