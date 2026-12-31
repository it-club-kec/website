import 'server-only'
import { cache } from 'react'
import type { Staff } from '@/lib/auth/staff'
import { readBlocks } from '@/lib/blocks'
import { must } from '@/lib/db/must'
import { countedRows, wordFilters } from '@/lib/db/search'
import { sessionDb, type SessionDb } from '@/lib/db/session'
import type { PostState } from './draft'
import type { PostKind } from './post'
import type { Answer, Note, NoteKind } from './review'
import { postFacts } from './staff-queries'

export type ReviewFilter = 'waiting' | 'writer' | 'published' | 'all'
const states: Record<ReviewFilter, PostState[]> = {
  waiting: ['in_review'],
  writer: ['changes'],
  published: ['published'],
  all: ['in_review', 'changes', 'published'],
}
const atOnce = 30

/** Used by the menu and the page in the same request. */
export const reviewCounts = cache(async () => {
  const db = await sessionDb()
  const count = async (state: PostState) => {
    const answer = await db
      .from('posts')
      .select('id', { count: 'exact', head: true })
      .eq('state', state)
      .is('deleted_at', null)
    must(answer)
    return answer.count ?? 0
  }
  const [waiting, writer] = await Promise.all([count('in_review'), count('changes')])
  return { waiting, writer }
})

async function communityWriters(db: SessionDb) {
  return new Set(must(await db.rpc('community_writers')))
}

/** Who waits longest stands first. Everything else starts with what changed last. */
export async function postsToReview(show: ReviewFilter, page: number, words = '') {
  const db = await sessionDb()
  let query = db
    .from('posts')
    .select(
      `id, kind, slug, title, state, author, author_name, sent_at, updated_at, published_at,
      post_notes(kind, done_how), post_reviews(id)`,
      { count: words ? 'exact' : undefined },
    )
    .in('state', states[show])
    .is('deleted_at', null)
  for (const filter of wordFilters(words, postFacts)) query = query.or(filter)
  query =
    show === 'waiting'
      ? query.order('sent_at').order('id')
      : query.order('updated_at', { ascending: false }).order('id', { ascending: false })
  const from = page * atOnce
  const [answer, outside] = await Promise.all([
    query.range(from, from + atOnce),
    communityWriters(db),
  ])
  const { rows: found, total } = countedRows(answer)
  return {
    total,
    more: found.length > atOnce,
    rows: found.slice(0, atOnce).map(({ post_notes, post_reviews, author, ...row }) => ({
      ...row,
      kind: row.kind as PostKind,
      state: row.state as PostState,
      isCommunity: outside.has(author),
      isSecond: post_reviews.length > 0,
      notes: post_notes.map(({ kind, done_how }) => ({
        kind: kind as NoteKind,
        answer: done_how as Answer | null,
      })),
    })),
  }
}

export async function isFromCommunity(author: string) {
  return (await communityWriters(await sessionDb())).has(author)
}

/** The database gives a writer only the notes that were sent to them. */
export async function notesOf(staff: Staff, post: { id: number }) {
  const db = await sessionDb()
  const [notes, reviews] = await Promise.all([
    db.from('post_notes').select('*').eq('post_id', post.id).order('id').limit(1000),
    db
      .from('post_reviews')
      .select('words, reviewer_name, created_at')
      .eq('post_id', post.id)
      .order('id', { ascending: false })
      .limit(1),
  ])
  return {
    /** The last time somebody asked for changes. */
    asked: must(reviews)[0] ?? null,
    notes: must(notes).map((row): Note => ({
      id: row.id,
      block: readBlocks([row.block])[0] ?? null,
      kind: row.kind as NoteKind,
      words: row.words,
      better: row.better,
      reviewer: row.reviewer_name,
      answer: row.done_how as Answer | null,
      canChange: row.reviewer === staff.userId && row.sent_at === null,
    })),
  }
}

export async function countOpenFixes(db: SessionDb, id: number) {
  const rows = must(
    await db
      .from('post_notes')
      .select('id')
      .eq('post_id', id)
      .eq('kind', 'fix')
      .is('done_at', null),
  )
  return rows.length
}
