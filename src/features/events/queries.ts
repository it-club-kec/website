import 'server-only'
import type { QueryData } from '@supabase/supabase-js'
import { cacheLife, cacheTag } from 'next/cache'
import { showBlocks, type ShownBlock } from '@/lib/blocks-shown'
import { life, tags } from '@/lib/cache'
import { must } from '@/lib/db/must'
import { publicDb } from '@/lib/db/public'
import { coverPicture } from '@/lib/media'
import { isSlug } from '@/lib/slug'
import type { EventDetails, EventKind, EventSummary, Registration } from './event'
import { openTimes } from './opening'

export type ListedEvent = EventSummary & {
  /** Only for calendars: the ID never changes, and the version grows with every edit. */
  id: number
  version: number
  updatedAt: string
  /** Its festival opens later than the event was planned, so nothing of it is on before. See opening.ts. */
  isHeld?: true
  /** Its festival has no date yet, so no list shows it, and its page leads to /dristi. */
  hasNoDate?: true
}
export type ShownEvent = Omit<EventDetails, 'blocks'> &
  ListedEvent & {
    blocks: ShownBlock[]
    /** Part of Dristi: a team registers there, not one person here. */
    arena: string | null
    /** Not part of Dristi, but teams register for it. */
    hasOwnTeams: boolean
  }

const columns =
  `id, version, updated_at, slug, title, kind, summary, place, cover_key, starts_at, ends_at,
  registration, google_form_url, opens_at, closes_at, closed_by_hand, seat_limit, waiting_list, cancelled_at, cancel_reason, held_until,
  cover:media(bucket, path, alt, width, height), seats:event_seats(taken, google_count),
  festival:festival_events!festival_events_event_id_fkey(arena, festival_id)` as const

const summaries = () => publicDb.from('events').select(columns)

function toSummary(row: QueryData<ReturnType<typeof summaries>>[number]): ListedEvent {
  const way = row.registration as Registration['way']
  // Without the answers sheet nobody counts the seats of a Google Form, so the page promises none.
  const taken = way === 'google' ? row.seats?.google_count : (row.seats?.taken ?? 0)
  const opensLater = row.opens_at !== null && Date.parse(row.opens_at) > Date.now()
  const isCancelled = row.cancelled_at !== null
  const { startsAt, endsAt, closesAt, ...waits } = openTimes(row)
  return {
    id: row.id,
    version: row.version,
    updatedAt: row.updated_at,
    ...(isCancelled && { cancelled: { reason: row.cancel_reason ?? '' } }),
    slug: row.slug,
    title: row.title,
    kind: row.kind as EventKind,
    summary: row.summary,
    place: row.place,
    startsAt,
    endsAt,
    ...waits,
    cover: coverPicture(row.cover, row.cover_key),
    registration: {
      way,
      googleFormUrl: opensLater ? null : row.google_form_url,
      opensAt: row.opens_at,
      closesAt,
      closedByHand: row.closed_by_hand || isCancelled,
      // Where teams take the places, only the pages of the teams count them.
      seatLimit: typeof taken === 'number' && !row.festival ? row.seat_limit : null,
      seatsTaken: taken ?? 0,
      waitingList: row.waiting_list,
    },
  }
}

/** Seats change without an editor, so events are looked at again every minute. */
export async function publishedEvents(): Promise<ListedEvent[]> {
  'use cache'
  cacheLife(life.clock)
  cacheTag(tags.events(), tags.opening(), tags.media())
  const rows = must(await summaries().order('starts_at', { ascending: false }).limit(200))
  return rows.map(toSummary).filter(({ hasNoDate }) => !hasNoDate)
}

/** Everything that took place or is on now. Dristi itself is left out, because its parts are events too. */
export async function eventsHeld() {
  'use cache'
  cacheLife(life.clock)
  const now = Date.now()
  return (await publishedEvents()).filter(
    ({ kind, cancelled, startsAt }) =>
      kind !== 'festival' && !cancelled && Date.parse(startsAt) <= now,
  ).length
}

export async function eventBySlug(slug: string): Promise<ShownEvent | null> {
  'use cache'
  if (!isSlug(slug)) return null
  cacheLife(life.clock)
  cacheTag(tags.event(slug), tags.opening(), tags.media())
  const row = must(
    await publicDb
      .from('events')
      .select(
        `${columns}, blocks,
        schedule:event_schedule(starts_at, title, details, is_break)`,
      )
      .eq('slug', slug)
      .order('starts_at', { referencedTable: 'schedule' })
      .limit(100, { referencedTable: 'schedule' })
      .maybeSingle(),
  )
  if (!row) return null
  const summary = toSummary(row)
  const opens = summary.isHeld ? Date.parse(summary.startsAt) : 0
  return {
    ...summary,
    arena: row.festival?.festival_id ? row.festival.arena : null,
    hasOwnTeams: row.festival?.festival_id === null,
    blocks: await showBlocks(row.blocks),
    // Steps before the opening would say the opposite of the date.
    schedule: row.schedule
      .filter((step) => Date.parse(step.starts_at) >= opens)
      .map((step) => ({
        startsAt: step.starts_at,
        title: step.title,
        details: step.details,
        isBreak: step.is_break,
      })),
  }
}
