'use server'

import { refresh } from 'next/cache'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { clearCache, tags } from '@/lib/cache'
import { DatabaseError, must } from '@/lib/db/must'
import type { SessionDb } from '@/lib/db/session'
import { drawPhoto, savePhoto as saveFile } from '@/lib/storage/person-photos'
import { personToEdit } from './staff'
import {
  addYearSchema,
  orderSchema,
  personSchema,
  photoSchema,
  showYearSchema,
  takeDownSchema,
  yearSchema,
} from './staff-schema'

/** One person can stand in several years, and each page of a year holds this name. */
function showPeople() {
  clearCache(tags.people())
  refresh()
}

const isGone = () =>
  new ActionProblem('refused', 'Somebody else deleted this in the meantime. Load the page again.')

/** A new person whose first answer got lost, and whom somebody changed since then. */
async function madeBefore(db: SessionDb, request_id: string) {
  const row = must(await db.from('people').select('id').match({ request_id }).maybeSingle())
  return row?.id ?? 0
}

export const savePerson = staffAction({
  name: 'team.person',
  right: 'pages',
  input: personSchema,
  run: async ({ values: { id, version, requestId, places, photoId, ...person }, db }) => {
    const answer = await db.rpc('person_save', {
      p_id: id,
      p_version: version,
      p_person: {
        name: person.name,
        photo_id: photoId,
        hair: person.hair,
        hair_color: person.hairColor,
        clothes: person.clothes,
        clothes_color: person.clothesColor,
        face: person.face,
        lashes: person.lashes,
        glasses: person.glasses,
        extra: person.extra,
        quote: person.quote || null,
        github_url: person.github,
        linkedin_url: person.linkedin,
        public_email: person.email,
      },
      p_places: places,
      p_request: requestId,
    })
    const stale = answer.error?.message === 'stale_version'
    if (answer.error?.message === 'not_found') throw isGone()
    if (answer.error?.code === '23503') {
      const isPhoto = answer.error.message.includes('photo')
      throw new ActionProblem(
        'refused',
        isPhoto
          ? 'This photo was deleted. Choose another one.'
          : 'One of these years was deleted. Load the page again.',
      )
    }
    const saved = stale ? null : must(answer)[0]
    if (saved) showPeople()
    const known = saved?.id ?? id ?? (await madeBefore(db, requestId))
    const now = await personToEdit(db, known)
    if (!now) throw isGone()
    const { words: current, ...rest } = now
    return { ...rest, current, saved: !stale }
  },
})

/** The database gives out the name of the files first, so what stops halfway is deleted by itself. */
export const savePhoto = staffAction({
  name: 'team.photo',
  right: 'pages',
  input: photoSchema,
  limit: { max: 60, seconds: 10 * 60 },
  run: async ({ values: { id, photo }, db }) => {
    const drawn = await drawPhoto(Buffer.from(await photo.arrayBuffer()))
    const begun = await db.rpc('person_photo_begin', { p_person: id })
    if (begun.error?.message === 'not_found') throw isGone()
    const file = must(begun)
    await saveFile(file, drawn)
    const { error } = await db.rpc('person_photo_set', {
      p_person: id,
      p_file: file,
      p_has_cut: false,
    })
    if (error?.message === 'not_found') throw isGone()
    if (error) throw new DatabaseError(error)
    showPeople()
  },
})

/** For somebody who asks to be taken off the site. The file of the photo is deleted too. */
export const takeDown = staffAction({
  name: 'team.take-down',
  right: 'pages',
  input: takeDownSchema,
  run: async ({ values: { id, what }, db }) => {
    must(await db.rpc('person_take_down', { p_id: id, p_everything: what === 'person' }))
    clearCache(tags.media())
    showPeople()
  },
})

export const addYear = staffAction({
  name: 'team.add-year',
  right: 'pages',
  input: addYearSchema,
  run: async ({ values: { year, from }, db }) => {
    const answer = await db.rpc('year_add', { p_slug: year, p_from: from })
    if (answer.error?.code === '23505') {
      throw new ActionProblem('invalid', undefined, { year: 'This year is there already.' })
    }
    must(answer)
    refresh()
    return { slug: year }
  },
})

export const showYear = staffAction({
  name: 'team.show-year',
  right: 'pages',
  input: showYearSchema,
  run: async ({ values: { id, version, show }, db }) => {
    if (show) {
      const { count, error } = await db
        .from('year_members')
        .select('id', { count: 'exact', head: true })
        .eq('year_id', id)
      if (error) throw new DatabaseError(error)
      if (!count) throw new ActionProblem('refused', 'Add at least one person first.')
    }
    const state = show ? 'published' : 'draft'
    const row = must(
      await db
        .from('club_years')
        .update({ state, version })
        .eq('id', id)
        .select('id')
        .maybeSingle(),
    )
    if (!row) throw isGone()
    showPeople()
  },
})

export const removeYear = staffAction({
  name: 'team.remove-year',
  right: 'pages',
  input: yearSchema,
  run: async ({ values: { id }, db }) => {
    const gone = must(await db.from('club_years').delete().eq('id', id).select('id'))
    if (gone.length === 0) {
      throw new ActionProblem('refused', 'Only a draft can be deleted. Load the page again.')
    }
    refresh()
  },
})

export const orderYear = staffAction({
  name: 'team.order',
  right: 'pages',
  input: orderSchema,
  run: async ({ values: { id, version, members }, db }) => {
    must(await db.rpc('year_order', { p_year: id, p_version: version, p_members: members }))
    showPeople()
  },
})
