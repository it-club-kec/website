import 'server-only'
import type { Match } from '@/features/dristi/board'
import { must } from '@/lib/db/must'
import { sessionDb } from '@/lib/db/session'

type Side = { id: number; name: string; blocked: boolean } | null
/** `team1` and `team2` are names, as on the public board, and `sides` has their IDs. */
export type StaffMatch = Match & { version: number; sides: [Side, Side] }

const columns = `id, version, game, round, slot, state, score1, score2, starts_at,
  one:teams!matches_team1_id_fkey(id, name, blocked), two:teams!matches_team2_id_fkey(id, name, blocked)` as const

type Row = {
  id: number
  version: number
  game: string
  round: number
  slot: number
  state: string
  score1: number | null
  score2: number | null
  starts_at: string | null
  one: Side
  two: Side
}
const toMatch = ({ starts_at, one, two, state, ...row }: Row): StaffMatch => ({
  ...row,
  state: state as Match['state'],
  at: starts_at,
  team1: one?.name ?? null,
  team2: two?.name ?? null,
  sides: [one, two],
})

export async function matchesOf(event: number) {
  const db = await sessionDb()
  const rows = must(
    await db
      .from('matches')
      .select(columns)
      .eq('event_id', event)
      .order('game')
      .order('round')
      .order('slot')
      .limit(1000),
  )
  return rows.map(toMatch)
}

export async function matchById(id: number) {
  const db = await sessionDb()
  const row = must(await db.from('matches').select(columns).eq('id', id).maybeSingle())
  return row && toMatch(row)
}
