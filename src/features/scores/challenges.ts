import 'server-only'
import { notFound } from 'next/navigation'
import { categoryName } from '@/features/dristi/words'
import { picturesById } from '@/features/media/queries'
import { readBlocks } from '@/lib/blocks'
import { must } from '@/lib/db/must'
import { sessionDb } from '@/lib/db/session'
import type { ChallengeValues } from './challenge-schema'
import { inputMoment } from './moment'

const flagsOf = async (event: number) =>
  new Set(
    must(await (await sessionDb()).rpc('challenges_with_flag', { p_event: event })).map(Number),
  )

/** Undo keeps the solve and takes its points back. Such a solve counts nowhere, as on the public board. */
async function takenBack(event: number) {
  const db = await sessionDb()
  const undos = must(
    await db
      .from('score_entries')
      .select('reverses_id, team:teams!inner(event_id)')
      .eq('team.event_id', event)
      .not('reverses_id', 'is', null)
      .limit(1000),
  )
  const lines = undos.flatMap(({ reverses_id }) => reverses_id ?? [])
  if (lines.length === 0) return []
  return must(
    await db.from('score_entries').select('solve:solves!inner(id, challenge_id)').in('id', lines),
  ).map(({ solve }) => solve)
}

export async function challengesOf(event: number) {
  const db = await sessionDb()
  const [rows, flags, undone] = await Promise.all([
    db
      .from('challenges')
      .select('id, title, category, points, state, opens_at, closes_at, deleted_at, solves(count)')
      .eq('event_id', event)
      .order('category')
      .order('points')
      .order('title')
      .limit(500),
    flagsOf(event),
    takenBack(event),
  ])
  const all = must(rows).map(({ solves, ...row }) => ({
    ...{ id: row.id, title: row.title, category: row.category, points: row.points },
    ...{ opensAt: row.opens_at, closesAt: row.closes_at },
    isPublished: row.state === 'published',
    isDeleted: row.deleted_at !== null,
    hasFlag: flags.has(row.id),
    solved:
      (solves[0]?.count ?? 0) - undone.filter(({ challenge_id }) => challenge_id === row.id).length,
  }))
  return {
    challenges: all.filter(({ isDeleted }) => !isDeleted),
    trash: all.filter(({ isDeleted }) => isDeleted),
  }
}
export type StaffChallenge = Awaited<ReturnType<typeof challengesOf>>['challenges'][number]

/** With the hints and who solved it. The flag is not part of it: nothing can read that. */
export async function challengeForStaff(event: number, id: number) {
  const db = await sessionDb()
  const [answer, flags, undone] = await Promise.all([
    db
      .from('challenges')
      .select(
        `id, version, title, slug, category, points, blocks, opens_at, closes_at, state,
        hints:challenge_hints(id, body, shown_at), solves(id, solved_at, team:teams(id, name, blocked))`,
      )
      .eq('id', id)
      .eq('event_id', event)
      .is('deleted_at', null)
      .order('shown_at', { referencedTable: 'hints' })
      .order('id', { referencedTable: 'hints' })
      .order('solved_at', { referencedTable: 'solves' })
      .maybeSingle(),
    flagsOf(event),
    takenBack(event),
  ])
  const row = must(answer)
  if (!row) return null
  const blocks = readBlocks(row.blocks)
  const solves = row.solves.filter(({ id }) => !undone.some((one) => one.id === id))
  return {
    ...{ id: row.id, version: row.version, hints: row.hints, solves },
    ...{ opensAt: row.opens_at, closesAt: row.closes_at },
    isPublished: row.state === 'published',
    hasFlag: flags.has(row.id),
    values: {
      title: row.title,
      slug: row.slug,
      category: categoryName(row.category),
      points: String(row.points),
      opens: inputMoment(row.opens_at),
      closes: inputMoment(row.closes_at),
      blocks: JSON.stringify(blocks),
    } satisfies ChallengeValues,
    pictures: await picturesById(
      blocks.flatMap((block) => (block.type === 'image' ? [block.mediaId] : [])),
    ),
  }
}

export async function challengeOr404(event: number, text: string) {
  const challenge = /^\d{1,15}$/.test(text) ? await challengeForStaff(event, Number(text)) : null
  return challenge ?? notFound()
}
