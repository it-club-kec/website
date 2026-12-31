'use server'

import { refresh } from 'next/cache'
import { deletedPictures } from '@/features/media/deleted-pictures'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { clearCache, tags } from '@/lib/cache'
import { must } from '@/lib/db/must'
import type { SessionDb } from '@/lib/db/session'
import { movedOn, notInTrash } from './moved-on'
import { addressSchema, pageIdSchema, savePageSchema } from './page-schema'
import { pagePictures, pageToEdit } from './page-staff'
import type { PageState } from './page-words'

const columns = 'id, slug, state, deleted_at' as const
type Row = { slug: string; state: string; deleted_at: string | null }

const isGone = () =>
  new ActionProblem('refused', 'This page is in the trash or deleted. Load the page again.')
const isPublic = (row: Row | null) => row?.state === 'published' && !row.deleted_at

const find = async (db: SessionDb, id: number) =>
  must(await db.from('pages').select(columns).eq('id', id).maybeSingle())

/** The site forgets what changed on it. Work on a draft clears nothing. */
function showChange(before: Row | null, after: Row) {
  if (isPublic(before) || isPublic(after)) {
    const slugs = new Set([before?.slug ?? after.slug, after.slug])
    // The database keeps the old address, and gives back one that a page stands on now.
    clearCache(tags.pages(), tags.redirects(), ...[...slugs].map((slug) => tags.page(slug)))
  }
  refresh()
}

export const savePage = staffAction({
  name: 'pages.save',
  right: 'pages',
  input: savePageSchema,
  run: async ({ values: { id, version, was, then, title, slug, inMenu, blocks }, db }) => {
    const before = id === null ? null : await find(db, id)
    if (id !== null && (!before || before.deleted_at)) throw isGone()
    if (before && then === 'save' && before.state !== was) throw movedOn(before.state)
    if (before?.slug === 'privacy' && slug !== 'privacy') {
      throw new ActionProblem('invalid', undefined, {
        slug: 'The whole site links to /privacy, so this address stays.',
      })
    }
    if (then === 'publish' || before?.state === 'published') {
      const missing = {
        ...(blocks.length === 0 && { blocks: 'Write some text first.' }),
        ...(await deletedPictures(blocks)),
      }
      if (Object.keys(missing).length > 0) throw new ActionProblem('invalid', undefined, missing)
    }

    const row = {
      title,
      slug,
      in_menu: inMenu,
      blocks,
      ...(then === 'publish' && { state: 'published' }),
    }
    const saved =
      id === null
        ? await db.from('pages').insert(row).select(columns).single()
        : await db
            .from('pages')
            .update({ ...row, version })
            .eq('id', id)
            .select(columns)
            .maybeSingle()
    if (saved.error?.code === '23505') {
      throw new ActionProblem('invalid', undefined, {
        slug: 'Another page has this address already. It can also be in the trash.',
      })
    }
    // Somebody else saved first. Nothing is written, and the form gets their words to join with these.
    const isStale = saved.error?.message === 'stale_version'
    const after = isStale ? null : must(saved)
    if (after) showChange(before, after)
    const now = await pageToEdit(db, after?.id ?? id ?? 0)
    if (!now || (!after && !isStale)) throw isGone()
    return {
      saved: after !== null,
      id: now.id,
      version: now.version,
      current: now.words,
      pictures: await pagePictures(now.words, { blocks: JSON.stringify(blocks) }),
    }
  },
})

/** Only what is in the trash. Pressed late, it must not take a page off the site. */
async function restore(db: SessionDb, id: number) {
  const before = await find(db, id)
  const after = must(
    await db
      .from('pages')
      .update({ deleted_at: null, state: 'draft' })
      .eq('id', id)
      .not('deleted_at', 'is', null)
      .select(columns)
      .maybeSingle(),
  )
  if (!before || !after) throw notInTrash()
  showChange(before, after)
}

async function change(
  db: SessionDb,
  id: number,
  fields: { state?: PageState; deleted_at?: string },
) {
  const before = await find(db, id)
  const after = must(
    await db.from('pages').update(fields).eq('id', id).select(columns).maybeSingle(),
  )
  if (!before || !after) throw isGone()
  showChange(before, after)
}

export const unpublishPage = staffAction({
  name: 'pages.unpublish',
  right: 'pages',
  input: pageIdSchema,
  run: ({ values: { id }, db }) => change(db, id, { state: 'draft' }),
})

export const trashPage = staffAction({
  name: 'pages.trash',
  right: 'pages',
  input: pageIdSchema,
  run: ({ values: { id }, db }) => change(db, id, { deleted_at: new Date().toISOString() }),
})

/** It comes back as a draft, so nothing returns to the site before somebody looked at it. */
export const restorePage = staffAction({
  name: 'pages.restore',
  right: 'pages',
  input: pageIdSchema,
  run: ({ values: { id }, db }) => restore(db, id),
})

export const addAddress = staffAction({
  name: 'redirects.add',
  right: 'pages',
  input: addressSchema,
  run: async ({ values: { from, to }, db }) => {
    const answer = await db.from('redirects').insert({ from_path: from, to_path: to })
    if (answer.error?.code === '23505') {
      throw new ActionProblem('invalid', undefined, {
        from: 'This address leads somewhere already. Remove that line first.',
      })
    }
    must(answer)
    clearCache(tags.redirects())
    refresh()
  },
})

export const removeAddress = staffAction({
  name: 'redirects.remove',
  right: 'pages',
  input: pageIdSchema,
  run: async ({ values: { id }, db }) => {
    must(await db.from('redirects').delete().eq('id', id))
    clearCache(tags.redirects())
    refresh()
  },
})
