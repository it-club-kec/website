import 'server-only'
import type { CoverKey } from '@/components/art/cover-keys'
import { picturesById } from '@/features/media/queries'
import type { Staff } from '@/lib/auth/staff'
import { readBlocks } from '@/lib/blocks'
import { must } from '@/lib/db/must'
import { countedRows, wordFilters } from '@/lib/db/search'
import { sessionDb } from '@/lib/db/session'
import { momentsOf } from '@/lib/months'
import type { Level, PostState, PostWords } from './draft'
import type { PostKind } from './post'

/** Who gets in. What they may do with a post is up to `publish`. */
export const writers = { right: ['write', 'publish'] } as const

export type PostFilter = 'published' | 'draft' | 'review' | 'changes' | 'trash'

const states = {
  published: 'published',
  draft: 'draft',
  review: 'in_review',
  changes: 'changes',
} as const
const atOnce = 30
/** What the lists show about a post. */
export const postFacts = {
  texts: ['title', 'slug', 'author_name', 'theme', 'level'],
  days: ['listed_at', 'updated_at'],
}
const cursor = /^(\d{4}-\d\d-\d\dT[\d:.]+[+-]\d\d:\d\d)_(\d{1,15})$/

/**
 * A writer works on their own posts. The database lets them read every published one too, as
 * everybody may, so their list has to ask for the author.
 */
export const authorFor = ({ rights, userId }: Staff) => (rights.includes('publish') ? null : userId)

/** Newest month first: the day it went on the site, or the day a draft was started. */
export async function staffPosts({
  staff,
  kind,
  show,
  words = '',
  before = '',
  when,
}: {
  staff: Staff
  kind: PostKind
  show?: PostFilter
  words?: string
  /** `next` of the page before. */
  before?: string
  /** '2027-02' or '2027' */
  when?: string
}) {
  let query = (await sessionDb())
    .from('posts')
    .select(
      'id, slug, title, state, author_name, updated_at, published_at, listed_at, deleted_at',
      {
        count: words ? 'exact' : undefined,
      },
    )
    .eq('kind', kind)
    .order('listed_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(atOnce + 1)
  const author = authorFor(staff)
  if (author) query = query.eq('author', author)
  query = show === 'trash' ? query.not('deleted_at', 'is', null) : query.is('deleted_at', null)
  if (show && show !== 'trash') query = query.eq('state', states[show])
  for (const filter of wordFilters(words, postFacts)) query = query.or(filter)
  if (when) {
    const [from, until] = momentsOf(when)
    query = query.gte('listed_at', from).lt('listed_at', until)
  }
  const [, at, id] = cursor.exec(before) ?? []
  if (at && id) query = query.or(`listed_at.lt."${at}",and(listed_at.eq."${at}",id.lt.${id})`)
  const { rows, total } = countedRows(await query)
  const shown = rows.slice(0, atOnce)
  const last = shown.at(-1)
  return {
    rows: shown,
    /** Of a later part nobody knows it. */
    total: at ? undefined : total,
    next: rows.length > atOnce && last ? `${last.listed_at}_${last.id}` : null,
  }
}
export type StaffPost = Awaited<ReturnType<typeof staffPosts>>['rows'][number]

/** Null when it does not exist, lies in the trash, or belongs to somebody else. */
export const postToEdit = (staff: Staff, kind: PostKind, id: number) => findPost(staff, id, kind)
/** The review does not care which of the two kinds it is. */
export const postToReview = (staff: Staff, id: number) => findPost(staff, id)

async function findPost(staff: Staff, id: number, kind?: PostKind) {
  const db = await sessionDb()
  let query = db.from('posts').select('*').eq('id', id).is('deleted_at', null)
  if (kind) query = query.eq('kind', kind)
  const author = authorFor(staff)
  if (author) query = query.eq('author', author)
  const row = must(await query.maybeSingle())
  if (!row) return null
  const words: PostWords = {
    title: row.title,
    summary: row.summary,
    slug: row.slug,
    theme: row.theme,
    level: row.level as Level,
    coverKey: row.cover_key as CoverKey,
    coverId: String(row.cover_id ?? ''),
    blocks: JSON.stringify(readBlocks(row.blocks)),
  }
  return {
    id: row.id,
    kind: row.kind as PostKind,
    version: row.version,
    author: row.author,
    authorName: row.author_name,
    sentAt: row.sent_at,
    state: row.state as PostState,
    words,
    updatedAt: row.updated_at,
    publishedAt: row.published_at,
  }
}
export type EditedPost = NonNullable<Awaited<ReturnType<typeof postToEdit>>>

/** Every picture in these versions of a text, the cover too. */
export function picturesOf(...versions: Pick<PostWords, 'coverId' | 'blocks'>[]) {
  const ids = versions.flatMap(({ coverId, blocks }) => [
    ...(coverId ? [Number(coverId)] : []),
    ...readBlocks(JSON.parse(blocks)).flatMap((block) =>
      block.type === 'image' ? [block.mediaId] : [],
    ),
  ])
  return picturesById([...new Set(ids)])
}
