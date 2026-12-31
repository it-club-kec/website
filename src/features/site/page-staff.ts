import 'server-only'
import { picturesOf } from '@/features/posts/staff-queries'
import { readBlocks } from '@/lib/blocks'
import { must } from '@/lib/db/must'
import { countedRows, wordFilters } from '@/lib/db/search'
import { sessionDb, type SessionDb } from '@/lib/db/session'
import type { PageState, PageWords } from './page-words'

export type PageFilter = PageState | 'trash'

/** There are few, so all of them stand on one page. What was changed last comes first. */
export async function staffPages(show: PageFilter | undefined, words = '') {
  let query = (await sessionDb())
    .from('pages')
    .select('id, slug, title, state, in_menu, updated_at, deleted_at')
    .order('updated_at', { ascending: false })
    .limit(200)
  query = show === 'trash' ? query.not('deleted_at', 'is', null) : query.is('deleted_at', null)
  if (show && show !== 'trash') query = query.eq('state', show)
  for (const filter of wordFilters(words, { texts: ['title', 'slug'] })) query = query.or(filter)
  return must(await query).map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    state: row.state as PageState,
    inMenu: row.in_menu,
    updatedAt: row.updated_at,
    inTrash: row.deleted_at !== null,
  }))
}

/** The text of /privacy, also when it lies in the trash. Null when nobody wrote it yet. */
export async function privacyPage() {
  const db = await sessionDb()
  return must(
    await db.from('pages').select('id, state, deleted_at').eq('slug', 'privacy').maybeSingle(),
  )
}

export async function pageToEdit(db: SessionDb, id: number) {
  const row = must(
    await db.from('pages').select('*').eq('id', id).is('deleted_at', null).maybeSingle(),
  )
  if (!row) return null
  const words: PageWords = {
    title: row.title,
    slug: row.slug,
    inMenu: row.in_menu ? 'on' : '',
    blocks: JSON.stringify(readBlocks(row.blocks)),
  }
  return {
    id: row.id,
    version: row.version,
    state: row.state as PageState,
    updatedAt: row.updated_at,
    words,
  }
}
export type EditedPage = NonNullable<Awaited<ReturnType<typeof pageToEdit>>>

export const pagePictures = (...versions: Pick<PageWords, 'blocks'>[]) =>
  picturesOf(...versions.map(({ blocks }) => ({ blocks, coverId: '' })))

const atOnce = 50

/** The newest first. */
export async function oldAddresses(page = 0, words = '') {
  let query = (await sessionDb())
    .from('redirects')
    .select('id, from_path, to_path', { count: words ? 'exact' : undefined })
  for (const filter of wordFilters(words, { texts: ['from_path', 'to_path'] })) {
    query = query.or(filter)
  }
  const { rows, total } = countedRows(
    await query.order('id', { ascending: false }).range(page * atOnce, (page + 1) * atOnce),
  )
  return {
    total,
    more: rows.length > atOnce,
    addresses: rows.slice(0, atOnce).map(({ id, from_path: from, to_path: to }) => ({
      id,
      from,
      to,
    })),
  }
}
