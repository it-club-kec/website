import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'
import type { EventKind } from '@/features/events/event'
import { life, tags } from '@/lib/cache'
import { must } from '@/lib/db/must'
import { publicDb } from '@/lib/db/public'
import { uploadedPicture } from '@/lib/media'
import { isSlug } from '@/lib/slug'
import type { Album, AlbumSummary } from './album'

const photoLimit = 500

export async function publishedAlbums(): Promise<AlbumSummary[]> {
  'use cache'
  cacheLife(life.faces)
  cacheTag(tags.albums(), tags.events(), tags.media())
  const rows = must(
    await publicDb
      .from('albums')
      .select(
        `slug, title, held_on, event:events(kind), ready:photos(media!inner(id)),
        first:photos(media!inner(bucket, store, path, alt, width, height))`,
      )
      .order('held_on', { ascending: false })
      .limit(200)
      .order('sort_order', { referencedTable: 'first' })
      .order('id', { referencedTable: 'first' })
      .limit(1, { referencedTable: 'first' })
      .limit(photoLimit, { referencedTable: 'ready' }),
  )
  return rows.map((row) => ({
    slug: row.slug,
    title: row.title,
    heldOn: row.held_on,
    kind: (row.event?.kind as EventKind | undefined) ?? null,
    photoCount: row.ready.length,
    cover: uploadedPicture(row.first[0]?.media ?? null),
  }))
}

export async function albumBySlug(slug: string): Promise<Album | null> {
  'use cache'
  if (!isSlug(slug)) return null
  cacheLife(life.faces)
  cacheTag(tags.album(slug), tags.events(), tags.media())
  const row = must(
    await publicDb
      .from('albums')
      .select(
        `slug, title, summary, held_on, event:events(slug, title, summary, kind),
        photos(media!inner(bucket, store, path, alt, width, height))`,
      )
      .eq('slug', slug)
      .order('sort_order', { referencedTable: 'photos' })
      .order('id', { referencedTable: 'photos' })
      .limit(photoLimit, { referencedTable: 'photos' })
      .maybeSingle(),
  )
  if (!row) return null
  const { event } = row
  return {
    slug: row.slug,
    title: row.title,
    summary: row.summary || event?.summary || '',
    heldOn: row.held_on,
    kind: (event?.kind as EventKind | undefined) ?? null,
    event: event && { slug: event.slug, title: event.title, summary: event.summary },
    photos: row.photos.flatMap(({ media }) => uploadedPicture(media) ?? []),
  }
}
