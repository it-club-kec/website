'use server'

import { refresh } from 'next/cache'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { clearCache, tags } from '@/lib/cache'
import { must } from '@/lib/db/must'
import type { SessionDb } from '@/lib/db/session'
import { movedOn, notInTrash } from './moved-on'
import { noticeIdSchema, noticeSchema, stripSchema } from './notice-schema'
import { noticeToEdit, stripToEdit } from './notice-staff'
import type { NoticeState } from './notice-words'

const isGone = () =>
  new ActionProblem('refused', 'This notice is in the trash or deleted. Load the page again.')

const find = async (db: SessionDb, by: { id: number } | { request_id: string }) =>
  must(await db.from('notices').select('id, state, deleted_at').match(by).maybeSingle())

export const saveNotice = staffAction({
  name: 'notices.save',
  right: 'pages',
  input: noticeSchema,
  run: async ({ values: { id: asked, version, requestId, was, then, ...notice }, db }) => {
    const before = await find(db, asked === null ? { request_id: requestId } : { id: asked })
    if ((asked !== null && !before) || before?.deleted_at) throw isGone()
    if (before && then === 'save' && before.state !== was) throw movedOn(before.state)
    const id = before?.id ?? null
    const row = {
      title: notice.title,
      message: notice.message,
      button_label: notice.button,
      link: notice.link,
      starts_at: notice.starts ?? '',
      ends_at: notice.ends ?? '',
      ...(then === 'publish' && { state: 'published' }),
    }
    const answer =
      id === null
        ? await db
            .from('notices')
            .insert({ ...row, request_id: requestId })
            .select('id')
            .single()
        : await db
            .from('notices')
            // The form of a new one knows no version. Its first try made version 1.
            .update({ ...row, version: version || 1 })
            .eq('id', id)
            .is('deleted_at', null)
            .select('id')
            .maybeSingle()
    const stale = answer.error?.message === 'stale_version'
    const saved = stale ? null : must(answer)
    if (!saved && !stale) throw isGone()
    if (saved) {
      clearCache(tags.notices())
      refresh()
    }
    const now = await noticeToEdit(db, saved?.id ?? id ?? 0)
    if (!now) throw isGone()
    const { words: current, ...rest } = now
    return { ...rest, current, saved: !stale }
  },
})

/** Only what is in the trash. Pressed late, it must not take a notice off Home. */
async function restore(db: SessionDb, id: number) {
  const row = must(
    await db
      .from('notices')
      .update({ deleted_at: null, state: 'draft' })
      .eq('id', id)
      .not('deleted_at', 'is', null)
      .select('id')
      .maybeSingle(),
  )
  if (!row) throw notInTrash()
  clearCache(tags.notices())
  refresh()
}

async function change(
  db: SessionDb,
  id: number,
  fields: { state?: NoticeState; deleted_at?: string },
) {
  const row = must(await db.from('notices').update(fields).eq('id', id).select('id').maybeSingle())
  if (!row) throw isGone()
  clearCache(tags.notices())
  refresh()
}

export const stopNotice = staffAction({
  name: 'notices.stop',
  right: 'pages',
  input: noticeIdSchema,
  run: ({ values: { id }, db }) => change(db, id, { state: 'draft' }),
})

export const trashNotice = staffAction({
  name: 'notices.trash',
  right: 'pages',
  input: noticeIdSchema,
  run: ({ values: { id }, db }) => change(db, id, { deleted_at: new Date().toISOString() }),
})

/** It comes back as a draft, so nothing returns to the site before somebody looked at it. */
export const restoreNotice = staffAction({
  name: 'notices.restore',
  right: 'pages',
  input: noticeIdSchema,
  run: ({ values: { id }, db }) => restore(db, id),
})

export const saveStrip = staffAction({
  name: 'home-strip.save',
  right: 'pages',
  input: stripSchema,
  run: async ({ values: { version, shows, emptyText, ...strip }, db }) => {
    const isOwn = shows === 'own'
    const answer = await db
      .from('home_strip')
      .update({
        version,
        shown: shows !== 'nothing',
        label: (isOwn && strip.label) || null,
        message: isOwn ? strip.message : null,
        button_label: isOwn ? strip.button : null,
        link: isOwn ? strip.link : null,
        starts_at: isOwn ? strip.starts : null,
        ends_at: isOwn ? strip.ends : null,
        empty_text: emptyText,
      })
      .eq('id', 1)
    const saved = answer.error?.message !== 'stale_version'
    if (saved) {
      must(answer)
      clearCache(tags.homeStrip())
      refresh()
    }
    const now = await stripToEdit(db)
    return { saved, version: now.version, current: now.words }
  },
})
