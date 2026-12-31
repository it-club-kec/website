import 'server-only'
import { contactId } from '../links'
import { adminDb } from './admin'
import { must } from './must'

/**
 * What only our server may do with the contact list. It makes the value that stands for a person from the
 * email, so nobody can bring back somebody who left by sending another one. Before everything with an `actor`,
 * check the right `contacts` with `staffAction`. The database checks it once more.
 */
export type ContactRow = {
  name: string
  email: string
  phone: string
  college: string
  class: string
  interests: string[]
}

export async function addContacts(
  actor: string,
  source: 'import' | 'hand',
  note: string,
  people: ContactRow[],
) {
  const rows = people.map((person) => ({ ...person, person: contactId(person.email) }))
  const answer = await adminDb.rpc('contacts_add', {
    p_actor: actor,
    p_people: rows,
    p_source: source,
    p_note: note,
  })
  return must(answer)[0] ?? { added: 0, filled: 0, same: 0, gone: 0 }
}

/** Which of these emails are on the list, and which of them left it. */
export async function knownContacts(actor: string, emails: string[]) {
  const byId = new Map(emails.map((email) => [contactId(email), email]))
  const rows = must(
    await adminDb.rpc('contacts_known', { p_actor: actor, p_people: [...byId.keys()] }),
  )
  const some = (left: boolean) =>
    rows.flatMap(({ person, has_left }) => (has_left === left ? (byId.get(person) ?? []) : []))
  return { there: some(false), left: some(true) }
}

type Downloaded = ContactRow & {
  source: string
  source_note: string
  agreed_at: string
  last_contact_at: string
}
/** Ask for the password first. The database writes in Activity who took the list. */
export const wholeContactList = async (actor: string) =>
  must(await adminDb.rpc('contacts_download', { p_actor: actor })) as Downloaded[]

/** Also for a webhook that says somebody unsubscribed at the email service. Safe to repeat. */
export const leaveContacts = async (email: string) =>
  must(await adminDb.rpc('contact_leave', { p_person: contactId(email) }))

/** Somebody who left and may want to come back. Null when they answered, left again, or 30 days are over. */
export async function askedToComeBack(question: number) {
  const [asked] = must(await adminDb.rpc('contact_return', { p_id: question }))
  return asked ?? null
}

export type InvitationLetter = {
  subject: string
  words: string
  event: {
    slug: string
    title: string
    kind: string
    place: string
    starts_at: string
    ends_at: string
    cover_key: string | null
  }
}
/** The words, and everybody who did not get them yet. */
export const invitationLetter = async (letter: number) =>
  must(await adminDb.rpc('contact_letter', { p_letter: letter })) as
    | (InvitationLetter & {
        event: { is_public: boolean; is_cancelled: boolean }
        people: { id: number; person: string; name: string; email: string }[]
      })
    | null

export const invitationSent = async (letter: number, contacts: number[]) =>
  must(await adminDb.rpc('contact_letter_sent', { p_letter: letter, p_contacts: contacts }))
