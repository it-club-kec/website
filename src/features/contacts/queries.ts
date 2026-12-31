import 'server-only'
import type { EventKind } from '@/features/events/event'
import { must } from '@/lib/db/must'
import { sessionDb, type SessionDb } from '@/lib/db/session'
import type { Filter } from './contact'

export const atOnce = 50

/** People in each filter, and how many of them an email can reach. */
export async function contactCounts() {
  const rows = must(await (await sessionDb()).rpc('contact_counts'))
  return Object.fromEntries(
    rows.map(({ filter, people, can_get }) => [filter, { people, canGet: can_get }]),
  ) as Record<Filter, { people: number; canGet: number }>
}

export async function contactList(filter: Filter, search: string, page: number) {
  const rows = must(
    await (
      await sessionDb()
    ).rpc('contact_list', {
      p_filter: filter,
      p_search: search,
      p_skip: (page - 1) * atOnce,
      p_limit: atOnce,
    }),
  )
  return { people: rows, total: rows[0]?.total ?? 0 }
}
export type ListedContact = Awaited<ReturnType<typeof contactList>>['people'][number]

export async function contactById(id: number) {
  const [person] = must(await (await sessionDb()).rpc('contact_get', { p_id: id }))
  // A function in the database has no types that say what can be empty.
  return person
    ? {
        ...person,
        added_by: person.added_by as string | null,
        ticked_at: person.ticked_at as string | null,
      }
    : null
}

/** People of each filter who have an invitation to the event already. They get no second one. */
export async function alreadyInvited(events: number[]) {
  const rows = must(await (await sessionDb()).rpc('contacts_invited', { p_events: events }))
  const invited: Record<number, Partial<Record<Filter, number>>> = {}
  for (const { event, filter, people } of rows) {
    invited[event] = { ...invited[event], [filter]: people }
  }
  return invited
}

export const letters = async () => must(await (await sessionDb()).rpc('contact_letters'))

const eventColumns = 'id, slug, title, kind, place, starts_at, ends_at, cover_key'

const openEvents = (db: SessionDb) =>
  db
    .from('events')
    .select(eventColumns)
    .eq('state', 'published')
    .is('deleted_at', null)
    .is('cancelled_at', null)
    .gt('starts_at', new Date().toISOString())

/** Events that somebody can still be invited to, the next one first. */
export async function eventsToInvite() {
  const rows = must(
    await openEvents(await sessionDb())
      .order('starts_at')
      .limit(50),
  )
  return rows.map(({ id, title, kind, starts_at }) => ({
    id,
    title,
    kind: kind as EventKind,
    startsAt: starts_at,
  }))
}

export const eventToInvite = async (id: number) =>
  must(
    await openEvents(await sessionDb())
      .eq('id', id)
      .maybeSingle(),
  )
