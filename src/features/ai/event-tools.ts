import 'server-only'
import { z } from 'zod'
import { arenas } from '@/features/dristi/arena'
import type { Ranked } from '@/features/dristi/ranked'
import { currentFestival, readBoard } from '@/features/dristi/queries'
import { rankGames } from '@/features/dristi/rank-games'
import { rankCtf, rankHackathon } from '@/features/dristi/ranked'
import type { CtfBoard, GamesBoard, HackathonBoard } from '@/features/dristi/board'
import { copyEvent } from '@/features/events/actions'
import { aiTool, done, ToolProblem } from '@/lib/ai/tool'
import { readBlocks } from '@/lib/blocks'
import { must } from '@/lib/db/must'
import type { SessionDb } from '@/lib/db/session'
import { siteLink } from '@/lib/links'
import { toMarkdown } from '@/lib/markdown'
import { nepalTime } from '@/lib/time'

const id = z.int().positive()
const onePage = 20
const eventLink = (event: number) => siteLink(`/dashboard/events/${event}`)
const at = (time: string | null) => time && nepalTime(time)

/** How many, by the ID of the event. What this connection may not know is left out. */
async function numbersOf(db: SessionDb, events: number[]) {
  const rows = must(await db.rpc('ai_event_numbers', { p_events: events }))
  return new Map(
    rows.map(({ event_id, ...numbers }) => [
      event_id,
      Object.fromEntries(Object.entries(numbers).filter(([, count]) => count !== null)),
    ]),
  )
}

const columns = `id, slug, title, kind, state, place, starts_at, ends_at, registration, seat_limit,
  cancelled_at` as const

export const eventTools = [
  aiTool({
    name: 'events_list',
    title: 'List events',
    right: 'events',
    kind: 'read',
    about:
      'Events with how many people have a seat, wait and came. Times are Nepal time. It gives no names of people.',
    input: z.strictObject({
      show: z.enum(['all', 'coming', 'past', 'draft']).default('all'),
      page: z.int().min(1).max(500).default(1),
    }),
    run: async ({ values: { show, page }, db }) => {
      const now = new Date().toISOString()
      let query = db.from('events').select(columns).is('deleted_at', null)
      if (show === 'draft') query = query.eq('state', 'draft')
      if (show === 'coming') query = query.eq('state', 'published').gt('ends_at', now)
      if (show === 'past') query = query.eq('state', 'published').lte('ends_at', now)
      const start = (page - 1) * onePage
      const rows = must(
        await query
          .order('starts_at', { ascending: show === 'coming' })
          .order('id')
          .range(start, start + onePage),
      )
      const shown = rows.slice(0, onePage)
      const numbers = await numbersOf(
        db,
        shown.map(({ id }) => id),
      )
      const events = shown.map((row) => ({
        ...{ id: row.id, title: row.title, kind: row.kind, state: row.state, place: row.place },
        ...{ startsAt: at(row.starts_at), endsAt: at(row.ends_at) },
        ...{ isCancelled: row.cancelled_at !== null, seatLimit: row.seat_limit },
        ...numbers.get(row.id),
      }))
      return { nextPage: rows.length > onePage ? page + 1 : null, content: { events } }
    },
  }),
  aiTool({
    name: 'event_read',
    title: 'Read an event',
    right: 'events',
    kind: 'read',
    about:
      'One event with its text as Markdown, its schedule, its sign-up settings and its numbers. Times are Nepal time.',
    input: z.strictObject({ id }),
    run: async ({ values, db }) => {
      const row = must(
        await db
          .from('events')
          .select(
            `${columns}, summary, blocks, opens_at, closes_at, waiting_list, closed_by_hand,
            cancel_reason, version, schedule:event_schedule(starts_at, title, details, is_break)`,
          )
          .eq('id', values.id)
          .is('deleted_at', null)
          .order('starts_at', { referencedTable: 'schedule' })
          .maybeSingle(),
      )
      if (!row) throw new ToolProblem('There is no such event. `events_list` shows them.')
      return {
        ...{ id: row.id, kind: row.kind, state: row.state, version: row.version },
        ...{ startsAt: at(row.starts_at), endsAt: at(row.ends_at) },
        isCancelled: row.cancelled_at !== null,
        signUp: {
          ...{ way: row.registration, seatLimit: row.seat_limit, waitingList: row.waiting_list },
          ...{ opensAt: at(row.opens_at), closesAt: at(row.closes_at) },
          closedByHand: row.closed_by_hand,
        },
        numbers: (await numbersOf(db, [row.id])).get(row.id),
        link: eventLink(row.id),
        ...(row.state === 'published' && { publicLink: siteLink(`/events/${row.slug}`) }),
        content: {
          ...{ title: row.title, place: row.place, summary: row.summary },
          markdown: toMarkdown({ blocks: readBlocks(row.blocks) }),
          schedule: row.schedule.map((step) => ({
            ...{ at: at(step.starts_at), title: step.title, details: step.details },
            isBreak: step.is_break,
          })),
          cancelReason: row.cancel_reason,
        },
      }
    },
  }),
  aiTool({
    name: 'event_copy',
    title: 'Copy an event as a draft',
    right: 'events',
    kind: 'free',
    about:
      'Makes a draft from an event, on another day, without its people. Every time moves with it. It does not publish it: give the person the link.',
    input: z.strictObject({
      id,
      title: z.string().max(200),
      date: z.string().max(10).describe('The day in Nepal, like 2027-02-14.'),
    }),
    run: async ({ values }) => {
      const copy = await done(copyEvent(values))
      return { id: copy.id, state: 'draft', link: eventLink(copy.id) }
    },
  }),
  aiTool({
    name: 'dristi_read',
    title: 'Read the plan of Dristi',
    right: 'scores',
    kind: 'read',
    about:
      'The newest festivals with their edition, countdown and events, and how many teams, challenges and matches each has. It never gives flags, team codes or people.',
    input: z.strictObject({}),
    run: async ({ db }) => {
      const rows = must(
        await db
          .from('events')
          .select(
            `id, title, state, starts_at, ends_at,
            settings:festival_settings(edition, countdown_on, countdown_to, countdown_words, after_words, details_shown, opened_at),
            parts:festival_events!festival_events_festival_id_fkey(arena, team_size,
              event:events!festival_events_event_id_fkey(id, title, state, starts_at, ends_at, deleted_at))`,
          )
          .eq('kind', 'festival')
          .is('deleted_at', null)
          .order('starts_at', { ascending: false })
          .limit(5),
      )
      const numbers = await numbersOf(
        db,
        rows.flatMap(({ parts }) => parts.map(({ event }) => event.id)),
      )
      const when = (row: { starts_at: string; ends_at: string }) => ({
        ...{ startsAt: at(row.starts_at), endsAt: at(row.ends_at) },
      })
      const festivals = rows.map(({ id, title, state, settings, parts, ...times }) => ({
        ...{ id, title, state, ...when(times) },
        ...{ edition: settings?.edition, countdownOn: settings?.countdown_on },
        ...{ countdownTo: at(settings?.countdown_to ?? null) },
        ...{ countdownWords: settings?.countdown_words, wordsAfter: settings?.after_words },
        ...{
          detailsShownBefore: settings?.details_shown,
          openedAt: at(settings?.opened_at ?? null),
        },
        events: parts
          .filter(({ event }) => !event.deleted_at)
          .map(({ arena, team_size, event }) => ({
            ...{ arena, teamSize: team_size, id: event.id, title: event.title },
            ...{ state: event.state, ...when(event), ...numbers.get(event.id) },
          })),
      }))
      return { link: siteLink('/dashboard/dristi'), content: { festivals } }
    },
  }),
  aiTool({
    name: 'dristi_scores',
    title: 'Read the scores of Dristi',
    right: 'scores',
    kind: 'read',
    about:
      'The first 50 places of one event of the festival, as every visitor sees them now. Teams choose their names themselves.',
    input: z.strictObject({ arena: z.enum(arenas) }),
    run: async ({ values: { arena } }) => {
      const [festival, board] = await Promise.all([currentFestival(), readBoard(arena)])
      if (!board) return { teams: 0, about: 'There is no board on the site at the moment.' }
      const rank: Record<typeof arena, () => Ranked[]> = {
        hackathon: () => rankHackathon(board as HackathonBoard),
        ctf: () => rankCtf(board as CtfBoard),
        games: () => rankGames(board as GamesBoard),
      }
      const places = rank[arena]()
      return {
        teams: places.length,
        content: {
          festival: festival?.name,
          places: places.slice(0, 50).map(({ place, name, points }) => ({ place, name, points })),
        },
      }
    },
  }),
]
