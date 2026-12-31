import 'server-only'
import { notFound } from 'next/navigation'
import { picturesById } from '@/features/media/queries'
import { readBlocks } from '@/lib/blocks'
import type { ShownBlock } from '@/lib/blocks-shown'
import { must } from '@/lib/db/must'
import { countedRows, wordFilters } from '@/lib/db/search'
import { sessionDb } from '@/lib/db/session'
import type { Tables } from '@/lib/db/types'
import { clubMailbox } from '@/lib/email/mailbox'
import { momentsOf } from '@/lib/months'
import { formatTime, fromNepalInput, nepalDay } from '@/lib/time'
import { eventKinds, type EventKind, type Registration } from './event'
import type { Details } from './schema'

type EventRow = Pick<
  Tables<'events'>,
  | 'title'
  | 'slug'
  | 'kind'
  | 'place'
  | 'summary'
  | 'blocks'
  | 'starts_at'
  | 'ends_at'
  | 'cover_key'
  | 'cover_id'
>
type StepRow = Pick<Tables<'event_schedule'>, 'starts_at' | 'title' | 'details' | 'is_break'>

const dayOf = (at: string) => nepalDay(Date.parse(at))
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(dayOf(to)) - Date.parse(dayOf(from))) / 86_400_000)

/** What the form of an event shows, in Nepal time. `detailsSchema` turns it back. */
export function toDetails(row: EventRow, schedule: StepRow[]): Details {
  const [date, lastDay] = [dayOf(row.starts_at), dayOf(row.ends_at)]
  return {
    title: row.title,
    slug: row.slug,
    date,
    starts: formatTime(row.starts_at),
    ends: formatTime(row.ends_at),
    ...(lastDay !== date && { lastDay }),
    place: row.place,
    kind: row.kind as EventKind,
    summary: row.summary,
    coverKey: (row.cover_key ?? 'general-color') as Details['coverKey'],
    coverId: String(row.cover_id ?? ''),
    blocks: JSON.stringify(readBlocks(row.blocks)),
    schedule: schedule.map((step) => ({
      day: String(daysBetween(row.starts_at, step.starts_at)),
      time: formatTime(step.starts_at),
      title: step.title,
      details: step.details,
      isBreak: step.is_break,
    })),
  }
}

/** Every picture that these versions of an event show, for the editor. */
export function picturesOf(...versions: Pick<Details, 'coverId' | 'blocks'>[]) {
  return picturesById(
    versions.flatMap(({ coverId, blocks }) => [
      ...(coverId ? [Number(coverId)] : []),
      ...readBlocks(JSON.parse(blocks)).flatMap((block) =>
        block.type === 'image' ? [block.mediaId] : [],
      ),
    ]),
  )
}

/** An event as the team sees it: drafts too. The database shows drafts only to staff. */
export async function eventForStaff(id: number) {
  const db = await sessionDb()
  const row = must(
    await db
      .from('events')
      .select(
        `id, version, state, updated_at, title, slug, kind, place, summary, blocks, starts_at, ends_at,
        cover_key, cover_id, registration, google_form_url, opens_at, closes_at, closed_by_hand, cancelled_at,
        seat_limit, waiting_list, seats:event_seats(taken, google_count),
        people:registrations(count), waiting:registrations(count),
        schedule:event_schedule(starts_at, title, details, is_break)`,
      )
      .eq('id', id)
      .is('deleted_at', null)
      .neq('people.state', 'cancelled')
      .eq('waiting.state', 'waiting')
      .order('starts_at', { referencedTable: 'event_schedule' })
      .order('id', { referencedTable: 'event_schedule' })
      .maybeSingle(),
  )
  if (!row) return null
  const way = row.registration as Registration['way']
  return {
    id: row.id,
    version: row.version,
    isPublished: row.state === 'published',
    isCancelled: row.cancelled_at !== null,
    updatedAt: row.updated_at,
    title: row.title,
    slug: row.slug,
    place: row.place,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    /** Who has a seat or waits for one. */
    people: row.people[0]?.count ?? 0,
    waiting: row.waiting[0]?.count ?? 0,
    details: toDetails(row, row.schedule),
    registration: {
      way,
      googleFormUrl: row.google_form_url,
      opensAt: row.opens_at,
      closesAt: row.closes_at,
      closedByHand: row.closed_by_hand,
      seatLimit: row.seat_limit,
      seatsTaken: row.seats?.taken ?? 0,
      waitingList: row.waiting_list,
    } satisfies Registration,
  }
}
export type StaffEvent = NonNullable<Awaited<ReturnType<typeof eventForStaff>>>

export const lists = {
  all: 'All',
  coming: 'Coming',
  draft: 'Draft',
  past: 'Past',
  trash: 'Trash',
} as const
export type List = keyof typeof lists
const onePage = 20
const facts = {
  texts: ['title', 'place', 'slug'],
  days: ['starts_at'],
  names: { kind: { ...eventKinds, other: '' } },
}

export async function eventsForStaff(
  list: List,
  page: number,
  now: number,
  words = '',
  when?: string,
) {
  const db = await sessionDb()
  const at = new Date(now).toISOString()
  let query = db
    .from('events')
    .select(
      'id, slug, title, state, starts_at, ends_at, updated_at, deleted_at, cancelled_at, people:registrations(count)',
      { count: 'exact' },
    )
    .neq('people.state', 'cancelled')
  query = list === 'trash' ? query.not('deleted_at', 'is', null) : query.is('deleted_at', null)
  for (const filter of wordFilters(words, facts)) query = query.or(filter)
  if (when) {
    const [from, until] = momentsOf(when)
    query = query.gte('starts_at', from).lt('starts_at', until)
  }
  if (list === 'draft') query = query.eq('state', 'draft')
  if (list === 'coming') query = query.eq('state', 'published').gt('ends_at', at)
  if (list === 'past') query = query.eq('state', 'published').lte('ends_at', at)
  query = query.order('starts_at', { ascending: list === 'coming' })
  const start = (page - 1) * onePage
  const { rows, total } = countedRows(
    await query.order('id', { ascending: false }).range(start, start + onePage - 1),
  )
  return { rows, total, pages: Math.ceil(total / onePage) }
}
export type ListedEvent = Awaited<ReturnType<typeof eventsForStaff>>['rows'][number]

/** For a page of one event. An ID that nobody made, or that is in the trash, is "not found". */
export async function eventOr404(params: Promise<{ id: string }>) {
  const { id } = await params
  const event = /^\d{1,15}$/.test(id) ? await eventForStaff(Number(id)) : null
  return event ?? notFound()
}

/** Emails of this event that wait for the next day, and how many the club’s mailbox still takes. Null without one. */
export async function mailboxRest(id: number) {
  const program = clubMailbox()
  if (!program) return null
  const db = await sessionDb()
  const [rest] = must(await db.rpc('gmail_rest', { p_about: 'event', p_id: id }))
  return rest ? { ...rest, program } : null
}

export async function eventId(slug: string) {
  const db = await sessionDb()
  const row = must(await db.from('events').select('id').eq('slug', slug).maybeSingle())
  return row?.id ?? notFound()
}

/** The text and the schedule of a draft, as the public page gets them. */
export async function forVisitors({ details, startsAt }: StaffEvent) {
  const pictures = new Map((await picturesOf(details)).map((picture) => [picture.id, picture]))
  const blocks = readBlocks(JSON.parse(details.blocks)).flatMap((block): ShownBlock[] => {
    if (block.type !== 'image') return [block]
    const picture = pictures.get(block.mediaId)
    return picture ? [{ ...block, picture }] : []
  })
  const midnight = Date.parse(fromNepalInput(dayOf(startsAt), '00:00'))
  const schedule = details.schedule.map(({ day, time, title, details, isBreak }) => {
    const [hours = 0, minutes = 0] = time.split(':').map(Number)
    const at = midnight + Number(day) * 86_400_000 + (hours * 60 + minutes) * 60_000
    return { startsAt: new Date(at).toISOString(), title, details, isBreak }
  })
  return { blocks, schedule }
}
