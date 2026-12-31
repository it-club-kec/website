import 'server-only'
import { notFound } from 'next/navigation'
import type { HackathonBoard } from '@/features/dristi/board'
import { must } from '@/lib/db/must'
import { sessionDb } from '@/lib/db/session'

/** More teams than any hall holds. The search looks only at these. */
const most = 500

async function placesOf(event: number, isByCommits: boolean) {
  const db = await sessionDb()
  if (isByCommits) {
    const { teams } = must(
      await db.rpc('hackathon_board', { p_event: event }),
    ) as unknown as HackathonBoard
    return teams.map(({ id, points, place }) => ({ team_id: id, points, place }))
  }
  return must(
    await db.from('scoreboard').select('team_id, points, place').eq('event_id', event).limit(most),
  )
}

/** By name, so nobody jumps away under a finger when points change. A blocked team has no place. */
export async function teamsOf(event: number, isByCommits = false) {
  const db = await sessionDb()
  const [teams, board] = await Promise.all([
    db
      .from('teams')
      .select('id, name, people, blocked')
      .eq('event_id', event)
      .order('name')
      .limit(most),
    placesOf(event, isByCommits),
  ])
  const places = new Map(board.map((row) => [row.team_id, row]))
  return must(teams).map((team) => {
    const { points, place } = places.get(team.id) ?? {}
    return { ...team, points: points ?? 0, place: place ?? null }
  })
}
export type StaffTeam = Awaited<ReturnType<typeof teamsOf>>[number]

/** With the people, which only maintainers and admins may read. */
export async function teamOr404(event: number, text: string, isByCommits = false) {
  if (!/^\d{1,15}$/.test(text)) notFound()
  const db = await sessionDb()
  const id = Number(text)
  const [team, board] = await Promise.all([
    db
      .from('teams')
      .select('id, name, people, blocked, created_at, members:team_members(id, name, email)')
      .eq('id', id)
      .eq('event_id', event)
      .order('id', { referencedTable: 'team_members' })
      .maybeSingle(),
    placesOf(event, isByCommits),
  ])
  const row = must(team)
  if (!row) notFound()
  const { points, place } = board.find((one) => one.team_id === id) ?? {}
  return { ...row, points: points ?? 0, place: place ?? null }
}
