import 'server-only'
import { must } from '@/lib/db/must'
import { countedRows } from '@/lib/db/search'
import { momentsOf } from '@/lib/months'
import { sessionDb, type SessionDb } from '@/lib/db/session'
import { uploadedPicture } from '@/lib/media'
import type { SitePicture } from './picture'

export const pictureColumns = 'id, bucket, store, path, alt, width, height' as const
type Row = Parameters<typeof uploadedPicture>[0] & { id: number }

export function toPicture(row: Row): SitePicture[] {
  const picture = uploadedPicture(row)
  return picture ? [{ ...picture, id: row.id }] : []
}

const atOnce = 24

const listed = `${pictureColumns}, owner, version, deleted_at` as const
const listedWithDay = `${listed}, created_at` as const

/** What people type is looked for as it is. No sign in it means "anything". */
export const plainWords = (text: string) => text.replace(/[^\p{L}\p{N}\s]/gu, '\\$&')

/** Pictures of the site, newest first. Album photos stay with their album, because only it knows who agreed. */
export async function sitePictures(
  db: SessionDb,
  {
    text = '',
    before,
    owner,
    inTrash = false,
    when,
    withDay = false,
  }: {
    text?: string
    before?: number
    owner?: string
    inTrash?: boolean
    when?: string
    /** The day of the upload. An AI connection may not read it. */
    withDay?: boolean
  },
) {
  let query = db
    .from('media')
    .select(withDay ? listedWithDay : (listed as typeof listedWithDay), {
      count: text ? 'exact' : undefined,
    })
    .eq('bucket', 'site')
    .eq('state', 'ready')
    .order('id', { ascending: false })
    .limit(atOnce + 1)
  query = inTrash ? query.not('deleted_at', 'is', null) : query.is('deleted_at', null)
  if (text) query = query.regexIMatch('alt', plainWords(text))
  if (before) query = query.lt('id', before)
  if (when) {
    const [from, until] = momentsOf(when)
    query = query.gte('created_at', from).lt('created_at', until)
  }
  if (owner) query = query.eq('owner', owner)
  const { rows, total } = countedRows(await query)
  const given: (Omit<(typeof rows)[number], 'created_at'> & { created_at?: string })[] = rows
  return { rows: given.slice(0, atOnce), more: rows.length > atOnce, total }
}

/** For an editor that opens with pictures in it. One that was deleted since then is left out. */
export async function picturesById(ids: number[]): Promise<SitePicture[]> {
  if (ids.length === 0) return []
  const db = await sessionDb()
  const rows = must(
    await db
      .from('media')
      .select(pictureColumns)
      .in('id', [...new Set(ids)])
      .eq('bucket', 'site')
      .eq('state', 'ready')
      .is('deleted_at', null),
  )
  return rows.flatMap(toPicture)
}
