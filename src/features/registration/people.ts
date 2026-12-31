import 'server-only'
import { everyRow } from '@/lib/db/every-row'
import { must } from '@/lib/db/must'
import { sessionDb } from '@/lib/db/session'
import type { EmailState, EventPerson, SentEmail } from './person'

export async function emailsOf(event: number): Promise<SentEmail[]> {
  const db = await sessionDb()
  const rows = await everyRow((from, to) =>
    db
      .rpc('event_emails', { p_event: event })
      .order('registration_id')
      .order('changed_at')
      .order('kind')
      .order('letter')
      .range(from, to),
  )
  return rows.map(({ registration_id, state, ...row }) => ({
    ...row,
    person: registration_id,
    state: state as EmailState,
  }))
}

/** Everybody who signed up, the first one first. */
export async function peopleOf(event: number): Promise<EventPerson[]> {
  const db = await sessionDb()
  const rows = await everyRow((from, to) =>
    db
      .from('registrations')
      .select('id, name, email, state, check_ins(scanned_at)')
      .eq('event_id', event)
      .order('id')
      .range(from, to),
  )
  return rows.map(({ check_ins, state, ...row }) => ({
    ...row,
    state: state as EventPerson['state'],
    isHere: check_ins !== null,
  }))
}

export async function lettersOf(event: number) {
  const db = await sessionDb()
  return must(
    await db
      .from('event_letters')
      .select('id, audience, subject, people, created_at')
      .eq('event_id', event)
      .order('id', { ascending: false })
      .limit(20),
  )
}

/** For the page of all registrations: what comes next, then what was last. */
export async function eventsWithPeople(now: number) {
  const db = await sessionDb()
  const at = new Date(now).toISOString()
  const events = () =>
    db
      .from('events')
      .select('id, slug, title, starts_at, ends_at')
      .eq('state', 'published')
      .eq('registration', 'form')
      .is('deleted_at', null)
  const [coming, past] = await Promise.all([
    events().gt('ends_at', at).order('starts_at').limit(8).then(must),
    events().lte('ends_at', at).order('starts_at', { ascending: false }).limit(4).then(must),
  ])
  return [...coming, ...past]
}
