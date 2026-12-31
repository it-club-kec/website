import 'server-only'
import type { SitePicture } from '@/features/media/picture'
import { plainWords, toPicture } from '@/features/media/queries'
import { must } from '@/lib/db/must'
import { countedRows, wordFilters } from '@/lib/db/search'
import { publicDb } from '@/lib/db/public'
import { sessionDb } from '@/lib/db/session'
import { uploadedPicture } from '@/lib/media'
import { daysOf } from '@/lib/months'
import { formatDay, nepalDay } from '@/lib/time'
import type { EditedAlbum } from './album-editor'

/** An album with every photo, also those that nobody outside may see yet. */
export async function albumForStaff(by: { id: number } | { event: number }) {
  const db = await sessionDb()
  const query = db
    .from('albums')
    .select(
      `id, version, slug, title, summary, held_on, state, agreed, updated_at,
      photos(id, waits, media(bucket, store, path, alt, width, height)), yes:album_agreements(at)`,
    )
    .is('deleted_at', null)
    .order('sort_order', { referencedTable: 'photos' })
    .order('id', { referencedTable: 'photos' })
    .order('at', { referencedTable: 'yes', ascending: false })
    .limit(1, { referencedTable: 'yes' })
  const row = must(
    await ('id' in by ? query.eq('id', by.id) : query.eq('event_id', by.event))
      .order('id')
      .limit(1)
      .maybeSingle(),
  )
  if (!row) return null
  const photos = row.photos.map(({ id, waits, media }) => ({
    id,
    waits,
    picture: uploadedPicture(media),
  }))
  return {
    id: row.id,
    version: row.version,
    slug: row.slug,
    isPublished: row.state === 'published',
    /** When somebody said last that the people agreed. */
    agreedAt: row.yes[0]?.at ?? null,
    photos,
    words: {
      title: row.title,
      summary: row.summary,
      heldOn: row.held_on,
      show: row.state === 'published',
      agreed: row.agreed && photos.every(({ waits }) => !waits),
    },
  }
}
export type StaffAlbum = NonNullable<Awaited<ReturnType<typeof albumForStaff>>>

export const toEdited = ({ agreedAt, ...album }: StaffAlbum): EditedAlbum => ({
  ...album,
  agreedOn: agreedAt && formatDay(agreedAt),
})

/** What an event shows before it has an album. `createAlbum` starts one with the same words. */
export const noAlbum = (event: { title: string; slug: string; startsAt: string }): EditedAlbum => ({
  id: null,
  version: 0,
  slug: event.slug,
  isPublished: false,
  agreedOn: null,
  photos: [],
  words: {
    title: event.title,
    summary: '',
    heldOn: nepalDay(Date.parse(event.startsAt)),
    show: false,
    agreed: false,
  },
})

export const albumLists = { all: 'All', draft: 'Draft', trash: 'Trash' } as const
export type AlbumList = keyof typeof albumLists
const onePage = 20

export async function albumsForStaff(list: AlbumList, page: number, words = '', when?: string) {
  const db = await sessionDb()
  let query = db
    .from('albums')
    .select(
      'id, title, held_on, state, updated_at, deleted_at, photos(count), event:events(id, deleted_at)',
      { count: 'exact' },
    )
  query = list === 'trash' ? query.not('deleted_at', 'is', null) : query.is('deleted_at', null)
  if (list === 'draft') query = query.eq('state', 'draft')
  if (when) {
    const [from, until] = daysOf(when)
    query = query.gte('held_on', from).lt('held_on', until)
  }
  for (const filter of wordFilters(words, { texts: ['title', 'slug'], days: ['held_on'] })) {
    query = query.or(filter)
  }
  const start = (page - 1) * onePage
  const { rows, total } = countedRows(
    await query
      .order('held_on', { ascending: false })
      .order('id', { ascending: false })
      .range(start, start + onePage - 1),
  )
  return { rows, total, pages: Math.ceil(total / onePage) }
}

const atOnce = 24

/** Newest first. It asks as a visitor. A photo without a description is called like its album. */
export async function publishedPhotos({ text, before }: { text: string; before?: number }) {
  let query = publicDb
    .from('photos')
    .select('media!inner(id, bucket, store, path, alt, width, height), album:albums!inner(title)')
    .order('media_id', { ascending: false })
    .limit(atOnce + 1)
  if (text) query = query.regexIMatch('album.title', plainWords(text))
  if (before) query = query.lt('media_id', before)
  const rows = must(await query)
  const pictures = new Map<number, SitePicture>()
  for (const { media, album } of rows.slice(0, atOnce)) {
    for (const one of toPicture(media))
      pictures.set(one.id, { ...one, alt: one.alt || album.title })
  }
  return { pictures: [...pictures.values()], more: rows.length > atOnce }
}
