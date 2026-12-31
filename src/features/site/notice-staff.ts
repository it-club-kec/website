import 'server-only'
import { must } from '@/lib/db/must'
import { countedRows, wordFilters } from '@/lib/db/search'
import { sessionDb, type SessionDb } from '@/lib/db/session'
import { momentsOf } from '@/lib/months'
import { toNepalInput } from '@/lib/time'
import type { NoticeState, NoticeStatus, NoticeWords, StripWords } from './notice-words'

export type NoticeFilter = NoticeStatus | 'trash'

const atOnce = 30
const facts = { texts: ['title', 'message', 'link'], days: ['starts_at', 'ends_at'] }

/** The newest start comes first, as on the site. */
export async function staffNotices(
  show: NoticeFilter | undefined,
  now: number,
  page = 0,
  words = '',
  when?: string,
) {
  const at = new Date(now).toISOString()
  let query = (await sessionDb())
    .from('notices')
    .select('id, title, starts_at, ends_at, state, deleted_at', {
      count: words ? 'exact' : undefined,
    })
    .order('starts_at', { ascending: false })
    .order('id', { ascending: false })
    .range(page * atOnce, (page + 1) * atOnce)
  query = show === 'trash' ? query.not('deleted_at', 'is', null) : query.is('deleted_at', null)
  if (when) {
    const [from, until] = momentsOf(when)
    query = query.gte('starts_at', from).lt('starts_at', until)
  }
  if (show === 'draft') query = query.eq('state', 'draft')
  if (show && show !== 'draft' && show !== 'trash') query = query.eq('state', 'published')
  if (show === 'planned') query = query.gt('starts_at', at)
  if (show === 'on') query = query.lte('starts_at', at).gt('ends_at', at)
  if (show === 'ended') query = query.lte('ends_at', at)
  for (const filter of wordFilters(words, facts)) query = query.or(filter)
  const { rows, total } = countedRows(await query)
  return {
    total,
    more: rows.length > atOnce,
    notices: rows.slice(0, atOnce).map((row) => ({
      id: row.id,
      title: row.title,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      state: row.state as NoticeState,
      inTrash: row.deleted_at !== null,
    })),
  }
}

export async function noticeToEdit(db: SessionDb, id: number) {
  const row = must(await db.from('notices').select('*').eq('id', id).maybeSingle())
  if (!row || row.deleted_at) return null
  const words: NoticeWords = {
    title: row.title,
    message: row.message,
    button: row.button_label ?? '',
    link: row.link ?? '',
    starts: toNepalInput(row.starts_at),
    ends: toNepalInput(row.ends_at),
  }
  return {
    id: row.id,
    version: row.version,
    state: row.state as NoticeState,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    words,
  }
}
export type EditedNotice = NonNullable<Awaited<ReturnType<typeof noticeToEdit>>>

export async function stripToEdit(db: SessionDb) {
  const row = must(await db.from('home_strip').select('*').single())
  const words: StripWords = {
    shows: !row.shown ? 'nothing' : row.message ? 'own' : 'event',
    label: row.label ?? '',
    message: row.message ?? '',
    button: row.button_label ?? '',
    link: row.link ?? '',
    starts: toNepalInput(row.starts_at),
    ends: toNepalInput(row.ends_at),
    emptyText: row.empty_text,
  }
  return { version: row.version, words }
}
