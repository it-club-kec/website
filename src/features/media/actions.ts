'use server'

import { createHash } from 'node:crypto'
import type { PostgrestSingleResponse } from '@supabase/supabase-js'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { anyStaff, isAllowed } from '@/lib/auth/staff'
import { clearCache, refresh, tags } from '@/lib/cache'
import { must } from '@/lib/db/must'
import { hasCloudinary } from '@/lib/storage/cloudinary'
import { cleanPicture, savePicture } from '@/lib/storage/pictures'
import type { PictureUse, Uploaded } from './picture'
import { pictureColumns, sitePictures, toPicture } from './queries'
import { describeSchema, findSchema, pictureSchema, uploadSchema } from './schema'

/**
 * One request does it all: the shrunk picture is under 1 MB and takes half a second. So there is no
 * upload link to misuse, and what stops halfway leaves a row that nobody sees and the next try finishes.
 */
export const uploadPicture = staffAction({
  name: 'media.upload',
  roles: anyStaff,
  input: uploadSchema,
  limit: { max: 300, seconds: 10 * 60 },
  run: async ({ values: { file, alt, bucket }, staff, db }): Promise<Uploaded> => {
    if (bucket === 'gallery' && !isAllowed(staff, { right: 'events' }))
      throw new ActionProblem('not_allowed')
    const bytes = Buffer.from(await file.arrayBuffer())
    const hash = createHash('sha256').update(bytes).digest('hex')
    const columns = `${pictureColumns}, state` as const
    const sentBefore = async () =>
      must(
        await db
          .from('media')
          .select(columns)
          .match({ owner: staff.userId, bucket, hash })
          .is('deleted_at', null)
          .maybeSingle(),
      )
    let known = await sentBefore()
    if (known?.store === 'cloudinary' && !hasCloudinary) {
      if (known.state === 'ready') {
        throw new ActionProblem(
          'refused',
          'This photo is at Cloudinary, and its settings are gone.',
        )
      }
      // It stopped halfway there. Now photos go to Supabase, so it starts again as a new one.
      const deleted_at = new Date().toISOString()
      must(await db.from('media').update({ deleted_at }).eq('id', known.id).select('id'))
      must(await db.rpc('media_remove', { p_id: known.id }))
      known = null
    }
    if (known?.state === 'ready') return { ...toPicture(known)[0]!, wasThere: true }

    const files = await cleanPicture(bytes)
    let row = known
    if (!row) {
      const added = await db.from('media').insert({ bucket, alt, hash }).select(columns).single()
      row = added.error?.code === '23505' ? await sentBefore() : must(added)
    }
    if (!row) throw new ActionProblem('failed')
    if (row.alt !== alt) must(await db.from('media').update({ alt }).eq('id', row.id).select('id'))
    const size = await savePicture({ ...row, bucket }, files)
    return toPicture({ ...row, ...size, alt })[0]!
  },
})

export const findPictures = staffAction({
  name: 'media.find',
  roles: anyStaff,
  input: findSchema,
  run: async ({ values, staff, db }) => {
    const owner = staff.writerFrom === 'community' ? staff.userId : undefined
    const { rows, more } = await sitePictures(db, { ...values, owner })
    return { pictures: rows.flatMap(toPicture), more }
  },
})

export const pictureUses = staffAction({
  name: 'media.uses',
  roles: anyStaff,
  input: pictureSchema,
  run: async ({ values: { id }, db }): Promise<PictureUse[]> =>
    must(await db.rpc('media_uses', { p_id: id })).map(({ kind, title, is_public }) => ({
      kind,
      title,
      isPublic: is_public,
    })),
})

/** The database changes nothing for a picture of somebody else, and says so only by its silence. */
function changed(answer: PostgrestSingleResponse<unknown[]>) {
  if (answer.error?.message === 'picture_in_use') {
    throw new ActionProblem(
      'refused',
      'A published page uses this picture. Ask a lead writer or an admin.',
    )
  }
  if (must(answer).length === 0) throw new ActionProblem('not_allowed')
  clearCache(tags.media())
  refresh()
}

export const describePicture = staffAction({
  name: 'media.describe',
  roles: anyStaff,
  input: describeSchema,
  run: async ({ values: { id, ...fields }, db }) => {
    changed(await db.from('media').update(fields).eq('id', id).select('id'))
  },
})

export const trashPicture = staffAction({
  name: 'media.trash',
  roles: anyStaff,
  input: pictureSchema,
  run: async ({ values: { id }, db }) => {
    const deleted_at = new Date().toISOString()
    changed(await db.from('media').update({ deleted_at }).eq('id', id).select('id'))
  },
})

export const restorePicture = staffAction({
  name: 'media.restore',
  roles: anyStaff,
  input: pictureSchema,
  run: async ({ values: { id }, db }) => {
    const back = await db.from('media').update({ deleted_at: null }).eq('id', id).select('id')
    if (back.error?.code === '23505') {
      throw new ActionProblem('refused', 'You uploaded this picture again. It is in Media already.')
    }
    changed(back)
  },
})

/** Not only out of sight: the picture and both files are gone. */
export const removePicture = staffAction({
  name: 'media.remove',
  roles: anyStaff,
  input: pictureSchema,
  run: async ({ values: { id }, db }) => {
    must(await db.rpc('media_remove', { p_id: id }))
    refresh()
  },
})
