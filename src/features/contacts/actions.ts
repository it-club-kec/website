'use server'

import { randomUUID } from 'node:crypto'
import { refresh } from 'next/cache'
import { checkPassword } from '@/features/account/login-server'
import { publicAction, staffAction } from '@/lib/action'
import { startGroupEmails } from '@/lib/email/group'
import { ActionProblem } from '@/lib/action-result'
import type { Staff } from '@/lib/auth/staff'
import { askedToComeBack, addContacts, knownContacts, wholeContactList } from '@/lib/db/contacts'
import { DatabaseError, must } from '@/lib/db/must'
import { invitationEmail } from '@/lib/email/invitation'
import { sendEmail } from '@/lib/email/send'
import { isLinkCode, siteLink } from '@/lib/links'
import { spreadsheet } from '@/lib/spreadsheet'
import { nepalDay } from '@/lib/time'
import { interestWords, sources } from './contact'
import { contactList, eventToInvite } from './queries'
import {
  addSchema,
  changeSchema,
  deleteSchema,
  downloadSchema,
  findSchema,
  importSchema,
  inviteSchema,
  knownSchema,
  leaveSchema,
  letterSchema,
  yesSchema,
} from './schema'

const right = 'contacts'
const few = { max: 10, seconds: 10 * 60 }

/** An action, so names and emails never stand in the address of the page, in its history or in a log. */
export const findPeople = staffAction({
  name: 'contacts.find',
  right,
  input: findSchema,
  run: async ({ values: { show, words } }) => ({ words, ...(await contactList(show, words, 1)) }),
})

export const addPerson = staffAction({
  name: 'contacts.add',
  right,
  input: addSchema,
  run: async ({ values, staff }) => {
    const { name, email, phone, college, class: year, interests } = values
    const person = { name, email, phone, college, class: year, interests }
    const { added, filled, gone } = await addContacts(staff.userId, 'hand', '', [person])
    if (gone) {
      throw new ActionProblem('invalid', undefined, {
        email:
          'This person left the list. Only they can come back, with the box in one of our forms.',
      })
    }
    refresh()
    return { result: added ? ('added' as const) : filled ? ('filled' as const) : ('same' as const) }
  },
})

/** Before an import, so that staff see what will happen with each row. */
export const knownPeople = staffAction({
  name: 'contacts.known',
  right,
  input: knownSchema,
  run: ({ values: { emails }, staff }) => knownContacts(staff.userId, emails),
})

export const importPeople = staffAction({
  name: 'contacts.import',
  right,
  input: importSchema,
  limit: few,
  run: ({ values: { people, from }, staff }) =>
    addContacts(
      staff.userId,
      'import',
      from,
      people.map((person) => ({ ...person, interests: [] })),
    ),
})

export const changePerson = staffAction({
  name: 'contacts.change',
  right,
  input: changeSchema,
  run: async ({ values, db }) => {
    must(
      await db.rpc('contact_change', {
        p_id: values.id,
        p_version: values.version,
        p_name: values.name,
        p_phone: values.phone,
        p_college: values.college,
        p_class: values.class,
        p_interests: values.interests,
      }),
    )
    refresh()
  },
})

export const deletePerson = staffAction({
  name: 'contacts.delete',
  right,
  input: deleteSchema,
  run: async ({ values: { id, keepOut }, db }) => {
    must(await db.rpc('contact_delete', { p_id: id, p_keep_out: keepOut }))
  },
})

/** Never as an address to open: the file holds the whole list, so it needs the password each time. */
export const downloadList = staffAction({
  name: 'contacts.download',
  right,
  input: downloadSchema,
  limit: few,
  run: async ({ values: { password }, staff }) => {
    await checkPassword(staff, password)
    const people = await wholeContactList(staff.userId)
    const rows = people.map((person) => [
      person.name,
      person.email,
      person.phone,
      person.college,
      person.class,
      interestWords(person.interests),
      sources[person.source as keyof typeof sources],
      person.source_note,
      nepalDay(Date.parse(person.agreed_at)),
      nepalDay(Date.parse(person.last_contact_at)),
    ])
    const heading = [
      'Name',
      'Email',
      'Phone',
      'College',
      'Class',
      'Interested in',
      'How they came',
      'From',
      'Agreed on',
      'Last tick or sign-up',
    ]
    return {
      name: `contacts-${nepalDay(Date.now())}.csv`,
      text: spreadsheet([heading, ...rows]),
    }
  },
})

type Letter = { event: number; subject: string; words: string }
async function emailFor(staff: Staff, { event: id, subject, words }: Letter) {
  const event = await eventToInvite(id)
  if (!event) throw new ActionProblem('refused', noEvent)
  // This link leaves nothing: it has no code. Only the real email has one, for each person.
  const me = { name: staff.name, stopLink: siteLink('/news/leave') }
  return invitationEmail({ subject, words, event }, me)
}
const noEvent = 'This event has started or is not on the site any more. Choose another one.'

export const previewInvitation = staffAction({
  name: 'contacts.preview',
  right,
  input: letterSchema,
  run: async ({ values, staff }) => {
    const { subject, html } = await emailFor(staff, values)
    return { subject, html }
  },
})

export const testInvitation = staffAction({
  name: 'contacts.test',
  right,
  input: letterSchema,
  limit: { max: 5, seconds: 10 * 60 },
  run: async ({ values, staff }) => {
    const { result, note } = await sendEmail({
      key: `invitation_test/${randomUUID()}/1`,
      kind: 'invitation_test',
      to: staff.email,
      content: await emailFor(staff, values),
      group: 'bulk',
      lastTry: true,
    })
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

const refusals: Record<string, string> = {
  event_over: noEvent,
  nobody: 'There is nobody new in this group.',
  people_changed: 'The list changed a moment ago. Look at the new number and press Send again.',
}

export const sendInvitation = staffAction({
  name: 'contacts.invite',
  right,
  input: inviteSchema,
  limit: few,
  run: async ({ values: { requestId, event, to, subject, words, people }, db }) => {
    try {
      const count = must(
        await db.rpc('contact_invite', {
          p_request_id: requestId,
          p_event: event,
          p_filter: to,
          p_subject: subject,
          p_words: words,
          p_people: people,
        }),
      )
      refresh()
      return { people: count }
    } catch (error) {
      const words = error instanceof DatabaseError && refusals[error.message]
      if (!words) throw error
      refresh()
      throw new ActionProblem('refused', words)
    }
  },
})

export const leaveNews = publicAction({
  name: 'contacts.leave',
  input: leaveSchema,
  // Nobody can guess the code, so the loose limit of `publicAction` is enough.
  limits: () => [],
  run: async ({ values: { id, version, code }, db }) => {
    if (!isLinkCode('leave-contacts', { id, version }, code)) {
      throw new ActionProblem('refused', 'This link does not work. Open it from our email again.')
    }
    must(await db.rpc('contact_leave', { p_person: id }))
    return { result: 'left' as const }
  },
})

/** The name that waits for the yes. Somebody else may have typed it, so the person sees it first. */
export const waitingName = publicAction({
  name: 'contacts.waiting_name',
  input: yesSchema,
  askHuman: false,
  limits: () => [],
  run: async ({ values: { id, version, code } }) => {
    if (!isLinkCode('news-again', { id, version }, code)) return { name: null }
    const asked = await askedToComeBack(version)
    return { name: asked?.person === id ? asked.name : null }
  },
})

export const wantNewsAgain = publicAction({
  name: 'contacts.come_back',
  input: yesSchema,
  limits: () => [],
  run: async ({ values: { id, version, code }, db }) => {
    if (!isLinkCode('news-again', { id, version }, code)) {
      throw new ActionProblem('refused', 'This link does not work. Open it from our email again.')
    }
    const email = must(await db.rpc('contact_come_back', { p_person: id, p_id: version }))
    if (!email) {
      throw new ActionProblem(
        'refused',
        'This link is too old. It works for 30 days, and we ask an address only once in six months.',
      )
    }
    await startGroupEmails(email)
    return { result: 'back' as const }
  },
})
