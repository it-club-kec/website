import 'server-only'
import { must } from '@/lib/db/must'
import { sessionDb, type SessionDb } from '@/lib/db/session'
import { countCommits } from './commits'

/** The database answers with at most this many rows at once. */
const onePage = 1000
const mostPages = 20

async function pushesOf(db: SessionDb, repositories: number[]) {
  const all: { repository_id: number; received_at: string }[] = []
  if (repositories.length === 0) return all
  for (let page = 0; page < mostPages; page++) {
    const rows = must(
      await db
        .from('commits')
        .select('repository_id, received_at')
        .in('repository_id', repositories)
        .order('id')
        .range(page * onePage, (page + 1) * onePage - 1),
    )
    all.push(...rows)
    if (rows.length < onePage) break
  }
  return all
}

type Event = { id: number; startsAt: string; endsAt: string }

/** Every team of a hackathon with what GitHub told us about its repository. */
export async function repositoriesOf(event: Event, now: number) {
  const db = await sessionDb()
  const teams = must(
    await db
      .from('teams')
      .select('id, name, blocked, repository:repositories(id, full_name, github_id)')
      .eq('event_id', event.id)
      .order('name')
      .limit(500),
  )
  const pushes = await pushesOf(
    db,
    teams.flatMap(({ repository }) => (repository ? [repository.id] : [])),
  )
  return teams.map(({ repository, ...team }) => ({
    ...team,
    repository: repository && {
      name: repository.full_name,
      isHeard: repository.github_id !== null,
      ...countCommits(
        pushes.filter(({ repository_id }) => repository_id === repository.id),
        event,
        now,
      ),
    },
  }))
}

export async function repositoryOf(team: number, event: Event, now: number) {
  const db = await sessionDb()
  const row = must(
    await db
      .from('repositories')
      .select('id, full_name, github_id, latest:commits(id, message, files, received_at)')
      .eq('team_id', team)
      .order('received_at', { referencedTable: 'latest', ascending: false })
      .order('id', { referencedTable: 'latest', ascending: false })
      .limit(5, { referencedTable: 'latest' })
      .maybeSingle(),
  )
  if (!row) return null
  return {
    ...{ name: row.full_name, isHeard: row.github_id !== null, latest: row.latest },
    ...countCommits(await pushesOf(db, [row.id]), event, now),
  }
}
export type TeamRepository = NonNullable<Awaited<ReturnType<typeof repositoryOf>>>
