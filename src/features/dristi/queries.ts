import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'
import { eventBySlug, type ShownEvent } from '@/features/events/queries'
import { showBlocks, type ShownBlock } from '@/lib/blocks-shown'
import { life, tags } from '@/lib/cache'
import { must } from '@/lib/db/must'
import { publicDb } from '@/lib/db/public'
import { isSlug } from '@/lib/slug'
import { arenas, isArena, type Arena, type ArenaEvent } from './arena'
import type { BoardName, Boards, HackathonBoard, OwnBoard } from './board'
import {
  dristiNamed,
  editionOf,
  editionsHeld,
  standard,
  toCountdown,
  type CountSettings,
} from './edition'
import { rankGames } from './rank-games'
import { rankCtf, rankHackathon, type Ranked } from './ranked'

export type Festival = {
  /** Dristi with its edition. The title of the event can say more. */
  name: string
  edition: string
  countdown: CountSettings
  /** Staff show only the countdown until it opens, so `arenas` is empty and nothing else of it may be shown. */
  isSecret: boolean
  event: ShownEvent
  arenas: (ShownEvent & ArenaEvent)[]
}

const settings =
  'edition, countdown_on, countdown_to, countdown_words, after_words, details_shown, opened_at' as const

/** The newest published festival with an event or a secret countdown. Null until the first one is planned. */
export async function currentFestival(): Promise<Festival | null> {
  'use cache'
  cacheLife(life.clock)
  cacheTag(tags.dristi(), tags.opening(), tags.events())
  const id = must(await publicDb.rpc('current_festival'))
  if (!id) return null
  const [festival, parts] = await Promise.all([
    publicDb
      .from('events')
      .select(`slug, title, settings:festival_settings(${settings})`)
      .eq('id', id)
      .single(),
    publicDb
      .from('festival_events')
      .select(
        `arena, team_size,
        event:events!festival_events_event_id_fkey(slug, seat_limit, teams(count))`,
      )
      .eq('festival_id', id),
  ])
  const row = must(festival)
  const planned = await eventBySlug(row.slug)
  if (!planned) return null
  const { details_shown, opened_at } = row.settings ?? { details_shown: true, opened_at: null }
  const countdown = row.settings ? toCountdown(row.settings) : standard
  const edition = editionOf(row)
  const base = { name: dristiNamed(edition), edition, countdown }
  if (planned.hasNoDate && !details_shown) {
    return {
      ...base,
      isSecret: true,
      event: { ...planned, ...opensAt(planned, countdown) },
      arenas: [],
    }
  }
  // Staff said that it is on, so it is, also before its own date.
  const isEarly = opened_at !== null && Date.parse(opened_at) < Date.parse(planned.startsAt)
  const event = isEarly ? { ...planned, startsAt: opened_at } : planned
  const all = await Promise.all(
    must(parts).map(async ({ arena, team_size, event: { slug, seat_limit, teams } }) => {
      const shown = await eventBySlug(slug)
      if (!shown || !isArena(arena)) return []
      const seatsTaken = teams[0]?.count ?? 0
      const registration = { ...shown.registration, seatLimit: seat_limit, seatsTaken }
      return [{ ...shown, arena, teamSize: team_size, registration }]
    }),
  )
  return {
    ...base,
    isSecret: false,
    event,
    arenas: all.flat().sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
  }
}

/** A secret festival opens at its start or at the time staff count to, whichever is later. */
function opensAt({ startsAt, endsAt }: ShownEvent, { isOn, to }: CountSettings) {
  if (!isOn || !to || Date.parse(to) <= Date.parse(startsAt)) return { startsAt, endsAt }
  const length = Date.parse(endsAt) - Date.parse(startsAt)
  return { startsAt: to, endsAt: new Date(Date.parse(to) + length).toISOString() }
}

/** Hackathons that are not part of Dristi and have teams of their own, the newest first. */
export async function ownHackathons(): Promise<(ShownEvent & ArenaEvent)[]> {
  'use cache'
  cacheLife(life.clock)
  cacheTag(tags.dristi(), tags.events())
  const rows = must(
    await publicDb
      .from('festival_events')
      .select(
        `team_size, scoring,
        event:events!festival_events_event_id_fkey(slug, seat_limit, teams(count))`,
      )
      .is('festival_id', null)
      .order('event_id', { ascending: false })
      .limit(50),
  )
  const all = await Promise.all(
    rows.map(async ({ team_size, scoring, event: { slug, seat_limit, teams } }) => {
      const shown = await eventBySlug(slug)
      if (!shown) return []
      const seatsTaken = teams[0]?.count ?? 0
      const registration = { ...shown.registration, seatLimit: seat_limit, seatsTaken }
      const own = { arena: 'hackathon', isOwn: true, isByCommits: scoring === 'commits' } as const
      return [{ ...shown, ...own, teamSize: team_size, registration }]
    }),
  )
  return all.flat().sort((a, b) => b.startsAt.localeCompare(a.startsAt))
}

export type Coming = { name: string; line: string }

async function nextDristi() {
  const row = must(await publicDb.from('dristi_next').select('shown, edition, line').single())
  return { ...row, name: dristiNamed(row.edition) }
}

/**
 * What visitors see on the pages of Dristi. `coming` is there when nobody knows if there is a next one: nothing is
 * planned, or staff said so. Then a festival that is not over stays hidden, because it has dates.
 */
export async function dristiNow(): Promise<{ festival: Festival | null; coming: Coming | null }> {
  'use cache'
  cacheLife(life.clock)
  cacheTag(tags.dristi(), tags.opening(), tags.events())
  const [planned, { shown, name, line }] = await Promise.all([currentFestival(), nextDristi()])
  const coming = { name, line }
  if (!planned) return { festival: null, coming }

  const isHidden = shown ? planned.event.hasNoDate : false
  return { festival: isHidden ? null : planned, coming: shown ? coming : null }
}

export async function dristiEditions() {
  'use cache'
  cacheLife(life.clock)
  cacheTag(tags.dristi(), tags.opening(), tags.events())
  const [planned, { edition }] = await Promise.all([currentFestival(), nextDristi()])
  const next = { edition, hasStarted: false }
  if (!planned) return editionsHeld([next])
  const { startsAt, hasNoDate, cancelled } = planned.event
  const hasStarted = !hasNoDate && !cancelled && Date.parse(startsAt) <= Date.now()
  return editionsHeld([next, { edition: planned.edition, hasStarted }])
}

const isBoard = (name: string): name is Exclude<BoardName, OwnBoard> =>
  name === 'overview' || arenas.some((arena) => arena === name)

async function arenaBoard<Name extends Arena>(name: Name): Promise<Boards[Name]> {
  const arena: Arena = name
  // Our own function made this JSON a moment ago. See `live_board` in 0500_dristi.sql.
  return must(await publicDb.rpc('live_board', { p_arena: arena })) as Boards[Name]
}

const firstFive = (teams: Ranked[]) => teams.filter(({ points }) => points > 0).slice(0, 5)

/** Straight from the database, for /api/live. Undefined when there is no such board. */
export async function readBoard<Name extends string>(name: Name) {
  if (name.startsWith('own-')) {
    // The list is kept, so made-up addresses do not reach the database.
    const slug = name.slice('own-'.length)
    if (!(await ownHackathons()).some((event) => event.slug === slug)) return undefined
    return must(await publicDb.rpc('own_board', { p_event_slug: slug })) as HackathonBoard | null
  }
  if (!isBoard(name)) return undefined
  if (name !== 'overview') return arenaBoard(name)
  const [hackathon, ctf, games] = await Promise.all([
    arenaBoard('hackathon'),
    arenaBoard('ctf'),
    arenaBoard('games'),
  ])
  return {
    at: hackathon?.at ?? ctf?.at ?? games?.at ?? new Date().toISOString(),
    hackathon: firstFive(rankHackathon(hackathon)),
    ctf: firstFive(rankCtf(ctf)),
    games: firstFive(rankGames(games)),
  }
}

/** For the first paint of a page. It can be minutes old, so the browser asks again at once. */
export async function firstBoard<Name extends BoardName>(name: Name): Promise<Boards[Name]> {
  'use cache'
  cacheLife(life.clock)
  cacheTag(tags.dristi())
  return (await readBoard(name)) as Boards[Name]
}

export type ShownChallenge = {
  id: number
  slug: string
  title: string
  category: string
  points: number
  closesAt: string
  blocks: ShownBlock[]
  hints: { id: number; body: string }[]
}

/** Only an open challenge of the festival we show. The database hides the others. */
export async function challengeBySlug(slug: string): Promise<ShownChallenge | null> {
  'use cache'
  if (!isSlug(slug)) return null
  cacheTag(tags.dristi(), tags.media())
  // A page that was asked for a second too early must not stay "not found".
  cacheLife({ ...life.clock, stale: 30, revalidate: 10 })
  const festival = await currentFestival()
  const event = festival?.arenas.find(({ arena }) => arena === 'ctf')
  if (!event) return null
  const row = must(
    await publicDb
      .from('challenges')
      .select(
        'id, slug, title, category, points, closes_at, blocks, hints:challenge_hints(id, body)',
      )
      .eq('event_id', event.id)
      .eq('slug', slug)
      .order('shown_at', { referencedTable: 'hints' })
      .maybeSingle(),
  )
  if (!row) return null
  const { closes_at, blocks, ...rest } = row
  return { ...rest, closesAt: closes_at, blocks: await showBlocks(blocks) }
}
