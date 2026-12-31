import 'server-only'
import { must } from '@/lib/db/must'
import { publicDb } from '@/lib/db/public'
import { uploadedPicture } from '@/lib/media'
import { type LifePicture, lifePlaces } from './club-life'

const media = 'id, bucket, store, path, alt, width, height' as const
const album = 'album:albums!inner(slug, title)' as const

type Row = Parameters<typeof uploadedPicture>[0] & { id: number }
const toLife = (row: Row, from: LifePicture['album']): LifePicture | null => {
  const picture = uploadedPicture(row)
  return picture && { ...picture, id: row.id, album: from }
}

/** Asks as a visitor, so a photo that is not public never comes, neither chosen nor by itself. */
export async function readClubLife() {
  const [chosen, latest, events] = await Promise.all([
    publicDb
      .from('home_photos')
      .select(`place, media!inner(${media}, photos(${album}))`)
      .order('place')
      .limit(3),
    // The same photo can be in two albums, so there are a few more than Home needs.
    publicDb
      .from('photos')
      .select(`media!inner(${media}), ${album}`)
      .order('media_id', { ascending: false })
      .limit(12),
    publicDb
      .from('events')
      .select(`media!inner(${media})`)
      .order('starts_at', { ascending: false })
      .limit(6),
  ])
  const places = lifePlaces.map((_, index): LifePicture | null => {
    const row = must(chosen).find(({ place }) => place === index + 1)
    return row ? toLife(row.media, row.media.photos[0]?.album ?? null) : null
  })
  // Pictures in drafts are nobody's business yet, so only albums and events that are out fill a free place.
  const newest = [
    ...must(latest).flatMap((row) => toLife(row.media, row.album) ?? []),
    ...must(events).flatMap((row) => toLife(row.media, null) ?? []),
  ]
  return {
    chosen: places,
    latest: newest.filter(({ id }, index) => newest.findIndex((one) => one.id === id) === index),
  }
}
