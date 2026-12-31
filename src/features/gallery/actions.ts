'use server'

import { refresh } from 'next/cache'
import { findSchema } from '@/features/media/schema'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { clearCache, tags } from '@/lib/cache'
import { DatabaseError, must } from '@/lib/db/must'
import type { SessionDb } from '@/lib/db/session'
import { makeSlug } from '@/lib/slug'
import { nepalDay } from '@/lib/time'
import {
  addSchema,
  albumSchema,
  createSchema,
  orderSchema,
  photoSchema,
  saveSchema,
} from './schema'
import { albumForStaff, publishedPhotos } from './staff'

const gone = () => new ActionProblem('refused', 'This album is in the trash. Bring it back first.')
const words: Record<string, () => ActionProblem> = {
  not_found: gone,
  has_album: () =>
    new ActionProblem('refused', 'Its event has a new album. Move that one to the trash first.'),
  needs_photos: () =>
    new ActionProblem('refused', 'Add a photo first. An empty album does not show.'),
  needs_agreement: () =>
    new ActionProblem('invalid', undefined, {
      agreed: 'Ask the people in the photos first. Then tick this box.',
    }),
  album_full: () =>
    new ActionProblem('refused', 'An album holds 500 photos. Take some out or make a new album.'),
}

/** The names that the database gives its refusals, in our words. */
function read<T>(answer: Parameters<typeof must<T>>[0]) {
  try {
    return must<T>(answer)
  } catch (error) {
    const problem = error instanceof DatabaseError && words[error.message]
    throw problem ? problem() : error
  }
}

async function showAlbums(db: SessionDb, id: number) {
  const row = must(await db.from('albums').select('slug').eq('id', id).maybeSingle())
  clearCache(tags.albums(), ...(row ? [tags.album(row.slug)] : []))
  refresh()
}

export const createAlbum = staffAction({
  name: 'albums.create',
  right: 'events',
  input: createSchema,
  run: async ({ values, db }) => {
    if ('title' in values) {
      const { title, heldOn } = values
      const id = read<number>(
        await db.rpc('album_create', {
          p_title: title,
          p_slug: makeSlug(title) || 'album',
          p_held_on: heldOn,
        }),
      )
      refresh()
      return { id }
    }
    const event = must(
      await db
        .from('events')
        .select('title, slug, starts_at')
        .eq('id', values.event)
        .is('deleted_at', null)
        .maybeSingle(),
    )
    if (!event) throw new ActionProblem('refused', 'This event is in the trash.')
    const id = read<number>(
      await db.rpc('album_create', {
        p_title: event.title,
        p_slug: event.slug,
        p_held_on: nepalDay(Date.parse(event.starts_at)),
        p_event: values.event,
      }),
    )
    return { id }
  },
})

export const saveAlbum = staffAction({
  name: 'albums.save',
  right: 'events',
  input: saveSchema,
  run: async ({ values, db }) => {
    const { id, version, title, summary, heldOn, show, agreed, photos } = values
    const answer = await db.rpc('album_save', {
      p_id: id,
      p_version: version,
      p_title: title,
      p_summary: summary,
      p_held_on: heldOn,
      p_publish: show,
      p_agreed: agreed,
      p_photos: photos,
    })
    const isOld = answer.error?.message === 'stale_version'
    if (!isOld) {
      read(answer)
      await showAlbums(db, id)
    }
    const now = await albumForStaff({ id })
    if (!now) throw gone()
    return { saved: !isOld, version: now.version, current: now.words }
  },
})

export const addPhotos = staffAction({
  name: 'albums.add_photos',
  right: 'events',
  input: addSchema,
  run: async ({ values: { album, pictures }, db }) => {
    const added = read<number>(await db.rpc('photos_add', { p_album: album, p_media: pictures }))
    // They wait for a yes, so the website does not change.
    refresh()
    return { added }
  },
})

export const orderPhotos = staffAction({
  name: 'albums.order_photos',
  right: 'events',
  input: orderSchema,
  run: async ({ values: { album, photos }, db }) => {
    read(await db.rpc('photos_order', { p_album: album, p_photos: photos }))
    await showAlbums(db, album)
  },
})

/** For good, in every album, also when somebody else added it. */
export const takeDownPhoto = staffAction({
  name: 'albums.take_down',
  right: 'events',
  input: photoSchema,
  run: async ({ values: { photo }, db }) => {
    const slugs = must(await db.rpc('photo_take_down', { p_photo: photo }))
    clearCache(tags.albums(), tags.media(), ...slugs.map((slug) => tags.album(slug)))
    refresh()
  },
})

export const trashAlbum = staffAction({
  name: 'albums.trash',
  right: 'events',
  input: albumSchema,
  run: async ({ values: { id }, db }) => {
    read(await db.rpc('album_trash', { p_id: id }))
    await showAlbums(db, id)
  },
})

export const restoreAlbum = staffAction({
  name: 'albums.restore',
  right: 'events',
  input: albumSchema,
  run: async ({ values: { id }, db }) => {
    read(await db.rpc('album_restore', { p_id: id }))
    refresh()
  },
})

/** Only what visitors may see, because these are for a page of the website. */
export const findAlbumPhotos = staffAction({
  name: 'albums.find_photos',
  right: ['pages', 'events'],
  input: findSchema,
  run: async ({ values }) => publishedPhotos(values),
})
