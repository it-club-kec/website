'use server'

import { isDeepStrictEqual } from 'node:util'
import { picturesById } from '@/features/media/queries'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import type { Staff } from '@/lib/auth/staff'
import { readBlocks, type Block } from '@/lib/blocks'
import { clearCache, refresh, tags } from '@/lib/cache'
import { must } from '@/lib/db/must'
import type { SessionDb } from '@/lib/db/session'
import { missingParts, readingMinutes, savesItself, type PostState } from './draft'
import type { PostKind } from './post'
import { countOpenFixes } from './review-queries'
import { publishPostSchema, postSchema, savePostSchema } from './schema'
import { picturesOf, postToEdit, writers } from './staff-queries'

const columns = `id, kind, slug, author, state, published_at, deleted_at, version,
  title, summary, theme, level, cover_key, cover_id, blocks` as const
type Row = {
  kind: string
  slug: string
  state: string
  published_at: string | null
  deleted_at: string | null
}

const isPublic = (row: Row | null) =>
  row?.state === 'published' &&
  !row.deleted_at &&
  Boolean(row.published_at && Date.parse(row.published_at) <= Date.now())

/** The site forgets what changed on it. Work on a draft clears nothing. */
function showChange(before: Row | null, after: Row) {
  const slugs = new Set([before?.slug ?? after.slug, after.slug])
  // An address that changed while it was off the site leads to the new one as soon as it is back.
  const isBack = after.state === 'published' && before?.state !== 'published'
  if (before?.published_at && (slugs.size > 1 || isBack)) clearCache(tags.redirects())
  if (!isPublic(before) && !isPublic(after)) return
  const kind = after.kind as PostKind
  clearCache(tags.posts(kind), ...[...slugs].map((slug) => tags.post(kind, slug)))
}

const find = async (db: SessionDb, id: number) =>
  must(await db.from('posts').select(columns).eq('id', id).maybeSingle())

/** Exactly these words are there already, so this repeats a save whose answer got lost. */
const holds = (row: object, words: object) => isDeepStrictEqual(row, { ...row, ...words })

/** A new post that was saved already, when only the answer to the page got lost. */
async function savedBefore(db: SessionDb, staff: Staff, kind: PostKind, words: { slug: string }) {
  const own = { kind, slug: words.slug, author: staff.userId }
  const row = must(
    await db.from('posts').select(columns).match(own).is('deleted_at', null).maybeSingle(),
  )
  return row && holds(row, words) ? row : null
}

/** The descriptions of all pictures of a post, as a visitor would get them. */
async function descriptions(cover: number | null, blocks: Block[]) {
  const ids = blocks.flatMap((block) => (block.type === 'image' ? [block.mediaId] : []))
  const pictures = await picturesById([...new Set(cover ? [cover, ...ids] : ids)])
  return Object.fromEntries(pictures.map(({ id, alt }) => [id, alt]))
}

async function deletedPictures(blocks: Block[]) {
  const images = blocks.flatMap((block, index) =>
    block.type === 'image' ? [{ index, id: block.mediaId }] : [],
  )
  const there = new Set((await picturesById(images.map(({ id }) => id))).map(({ id }) => id))
  return Object.fromEntries(
    images
      .filter(({ id }) => !there.has(id))
      .map(({ index }) => [
        `blocks.${index}.mediaId`,
        'This picture was deleted. Choose another one.',
      ]),
  )
}

/** Saves, and with `then` also sends it for review or publishes it, all in one step. */
export const savePost = staffAction({
  name: 'posts.save',
  ...writers,
  input: savePostSchema,
  run: async ({ values, staff, db }) => {
    const {
      id: asked,
      version: known,
      kind,
      then,
      coverId,
      coverKey,
      used,
      openFixes,
      opened,
      quiet,
      writer,
      ...typed
    } = values
    if (writer !== staff.userId) {
      throw new ActionProblem(
        'refused',
        'Another person is logged in here now. Log in as yourself to save these words.',
      )
    }
    const mayPublish = staff.rights.includes('publish')
    const words = { ...typed, cover_key: coverKey, cover_id: coverId }
    if (then === 'publish' && !mayPublish) throw new ActionProblem('not_allowed')
    if (quiet && (then !== 'save' || !savesItself(opened))) throw new ActionProblem('not_allowed')
    const before =
      asked === null ? await savedBefore(db, staff, kind, words) : await find(db, asked)
    if (then === 'publish' && before) await checkOpenFixes(db, before.id, openFixes)
    if (asked !== null && before?.kind !== kind) throw new ActionProblem('not_allowed')
    if (before?.deleted_at) {
      throw new ActionProblem(
        'refused',
        `This ${kind} is in the trash. Bring it back first, then save.`,
      )
    }
    if (before?.state === 'published' && !mayPublish) {
      throw new ActionProblem(
        'not_allowed',
        'It is published now. Ask a lead writer or an admin to change it.',
      )
    }
    const id = asked ?? before?.id ?? null
    const isThere = before !== null && holds(before, words)
    const version = isThere ? before.version : known
    const next = { save: before?.state ?? 'draft', review: 'in_review', publish: 'published' }
    const state = next[then] as PostState
    // The form sends old words again by itself when only the version is different. So a save could
    // change what somebody published or sent back since then, and nobody would have seen it.
    const repeats = isThere && (then === 'save' || state === before.state)
    const hasMoved = before !== null && before.state !== opened && !repeats

    if (coverId && (await picturesById([coverId])).length === 0) {
      throw new ActionProblem('invalid', undefined, {
        coverId: 'This cover was deleted. Choose another one.',
      })
    }
    if (!hasMoved && (then !== 'save' || state === 'published')) {
      const missing = { ...missingParts(values), ...(await deletedPictures(words.blocks)) }
      if (Object.keys(missing).length > 0) throw new ActionProblem('invalid', undefined, missing)
    }

    const isFirstTime = !before?.published_at || Date.parse(before.published_at) > Date.now()
    const row = {
      ...words,
      reading_minutes: readingMinutes(words.blocks),
      state,
      ...(then === 'publish' && isFirstTime && { published_at: new Date().toISOString() }),
    }
    const save = async () =>
      id === null
        ? await db
            .from('posts')
            .insert({ ...row, kind })
            .select(columns)
            .single()
        : await db
            .from('posts')
            .update({ ...row, version })
            .eq('id', id)
            .select(columns)
            .maybeSingle()
    const saved = hasMoved ? null : await save()
    if (saved?.error?.code === '23505') {
      throw new ActionProblem('invalid', undefined, {
        slug: `Another ${kind} has this link already. It can also be in the trash.`,
      })
    }
    // Somebody else was first. Nothing is written, and the form gets their words to join with these.
    const isStale = saved === null || saved.error?.message === 'stale_version'
    const after = isStale ? null : must(saved)
    if (after) {
      for (const note of used) {
        must(await db.rpc('post_note_done', { p_note: note, p_how: 'used' }))
      }
      showChange(before, after)
    }
    // The page of somebody who types is not built again for every pause.
    if (hasMoved || (after && (!quiet || used.length > 0))) refresh()
    const now = await postToEdit(staff, kind, after?.id ?? id ?? 0)
    if (!now || (!after && !isStale)) throw new ActionProblem('not_allowed')
    const sent = { coverId: String(coverId ?? ''), blocks: JSON.stringify(words.blocks) }
    return {
      saved: after !== null,
      id: now.id,
      version: now.version,
      state: now.state,
      words: now.words,
      pictures: await picturesOf(now.words, sent),
    }
  },
})

/** Somebody else can write a note while this person is about to publish. */
async function checkOpenFixes(db: SessionDb, id: number, seen: number) {
  const open = await countOpenFixes(db, id)
  if (open <= seen) return
  refresh()
  throw new ActionProblem(
    'refused',
    `${open === 1 ? 'One “Fix this” note is' : `${open} “Fix this” notes are`} still open. Read them, then publish.`,
  )
}

/** For the reviewer: publishes what they read. If the writer saved since then, nothing happens. */
export const publishPost = staffAction({
  name: 'posts.publish',
  right: 'publish',
  input: publishPostSchema,
  run: async ({ values: { id, version, openFixes, pictures }, db }) => {
    const before = await find(db, id)
    if (!before || before.deleted_at) throw new ActionProblem('not_allowed')
    if (before.state === 'published') {
      throw new ActionProblem('refused', 'Somebody else published it already.')
    }
    if (before.version !== version) throw new ActionProblem('changed')
    await checkOpenFixes(db, id, openFixes)
    const blocks = readBlocks(before.blocks)
    if (!isDeepStrictEqual(await descriptions(before.cover_id, blocks), pictures)) {
      throw new ActionProblem('changed')
    }
    const missing = {
      ...missingParts({ kind: before.kind as PostKind, summary: before.summary, blocks }),
      ...(await deletedPictures(blocks)),
    }
    if (Object.keys(missing).length > 0) {
      throw new ActionProblem(
        'refused',
        `Something is missing: ${Object.values(missing).join(' ')} Correct it in the editor or ask for changes.`,
      )
    }
    const isFirstTime = !before.published_at || Date.parse(before.published_at) > Date.now()
    const after = must(
      await db
        .from('posts')
        .update({
          state: 'published',
          version,
          ...(isFirstTime && { published_at: new Date().toISOString() }),
        })
        .eq('id', id)
        .select(columns)
        .maybeSingle(),
    )
    if (!after) throw new ActionProblem('not_allowed')
    showChange(before, after)
    refresh()
  },
})

type Change = { state?: PostState; deleted_at?: string | null }

async function change(db: SessionDb, id: number, fields: Change) {
  const before = await find(db, id)
  const after = must(
    await db.from('posts').update(fields).eq('id', id).select(columns).maybeSingle(),
  )
  if (!before || !after) throw new ActionProblem('not_allowed')
  showChange(before, after)
  refresh()
  return { version: after.version, state: after.state as PostState }
}

export const unpublishPost = staffAction({
  name: 'posts.unpublish',
  right: 'publish',
  input: postSchema,
  run: ({ values: { id }, db }) => change(db, id, { state: 'draft' }),
})

export const trashPost = staffAction({
  name: 'posts.trash',
  ...writers,
  input: postSchema,
  run: ({ values: { id }, db }) => change(db, id, { deleted_at: new Date().toISOString() }),
})

/** It comes back as a draft, so nothing returns to the site before somebody looked at it. */
export const restorePost = staffAction({
  name: 'posts.restore',
  ...writers,
  input: postSchema,
  run: ({ values: { id }, db }) => change(db, id, { deleted_at: null, state: 'draft' }),
})
