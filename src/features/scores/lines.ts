import 'server-only'
import type { Staff } from '@/lib/auth/staff'
import { must } from '@/lib/db/must'
import { sessionDb } from '@/lib/db/session'

/** The newest lines of points first. An undo is newer than its line, so the list always knows it. */
export async function pointLines(
  of: { event: number } | { team: number },
  staff: Staff,
  most: number,
) {
  const db = await sessionDb()
  const query = db
    .from('score_entries')
    .select(
      'id, points, reason, solve_id, match_id, reverses_id, created_by, created_at, team:teams!inner(id, name, event_id)',
    )
    .order('id', { ascending: false })
    .limit(most)
  const rows = must(
    await ('event' in of ? query.eq('team.event_id', of.event) : query.eq('team_id', of.team)),
  )
  const people = [...new Set(rows.flatMap(({ created_by }) => created_by ?? []))]
  // A maintainer may read only their own account, an admin all of them.
  const names = new Map(
    people.length === 0
      ? []
      : must(
          await db.from('staff_accounts').select('user_id, display_name').in('user_id', people),
        ).map(({ user_id, display_name }) => [user_id, display_name]),
  )
  const undone = new Set(rows.map(({ reverses_id }) => reverses_id))
  const by = (id: string | null) => {
    if (!id) return 'the website'
    return id === staff.userId ? 'you' : (names.get(id) ?? 'another organizer')
  }
  return rows.map((row) => ({
    ...{ id: row.id, points: row.points, reason: row.reason, at: row.created_at },
    team: { id: row.team.id, name: row.team.name },
    by: by(row.created_by),
    kind: row.reverses_id
      ? ('undo' as const)
      : row.match_id
        ? ('match' as const)
        : row.solve_id
          ? ('solve' as const)
          : ('hand' as const),
    isUndone: undone.has(row.id),
  }))
}
export type PointLine = Awaited<ReturnType<typeof pointLines>>[number]
