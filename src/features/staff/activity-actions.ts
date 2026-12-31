'use server'

import { refresh } from 'next/cache'
import { z } from 'zod'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { adminOnly } from '@/lib/auth/staff'
import { clearCache, tags } from '@/lib/cache'
import { toCsv } from '@/lib/csv'
import { formatDay, formatTime, nepalDay } from '@/lib/time'
import { activityLine, areas, type ActivityRow, type Area } from './activity'
import { accountNames, activityBefore } from './overview'

const withState = ['posts', 'pages', 'notices', 'events', 'albums', 'challenges'] as const

/** It comes back as a draft, so nothing returns to the site before somebody looked at it. */
export const bringBack = staffAction({
  name: 'activity.bring-back',
  roles: adminOnly,
  input: z.strictObject({ table: z.enum([...withState, 'media']), id: z.int().positive() }),
  run: async ({ values: { table, id }, db }) => {
    const answer =
      table === 'media'
        ? await db.from('media').update({ deleted_at: null }).eq('id', id).select('id')
        : table === 'albums'
          ? await db
              .rpc('album_restore', { p_id: id })
              .then(({ error }) => ({ error, data: [{ id }] }))
          : await db
              .from(table)
              .update({ deleted_at: null, state: 'draft' })
              .eq('id', id)
              .not('deleted_at', 'is', null)
              .select('id')
    if (answer.error?.code === '23505') {
      throw new ActionProblem('refused', 'Another one like this is there already.')
    }
    if (answer.error?.message === 'has_album') {
      throw new ActionProblem('refused', 'Its event has a new album already.')
    }
    if (answer.error || !answer.data?.length) {
      throw new ActionProblem('refused', 'It is not in the trash any more. Load the page again.')
    }
    if (table === 'media') clearCache(tags.media())
    refresh()
    return { isDraft: table !== 'media' }
  },
})

const most = 10_000

export const activityFile = staffAction({
  name: 'activity.file',
  roles: adminOnly,
  limit: { max: 10, seconds: 60 * 60 },
  input: z.strictObject({
    area: z.enum(Object.keys(areas) as [Area, ...Area[]]).optional(),
    text: z.string().max(100),
  }),
  run: async ({ values }) => {
    const rows: ActivityRow[] = []
    for (let more = true; more && rows.length < most;) {
      const next = await activityBefore(rows.at(-1)?.id, 1000, values)
      rows.push(...next)
      more = next.length === 1000
    }
    const names = await accountNames(rows)
    const lines = rows.map((row) => {
      const { text, fields } = activityLine(row, names)
      return [formatDay(row.at), formatTime(row.at), text, fields]
    })
    return {
      name: `activity-${nepalDay(Date.now())}.csv`,
      text: toCsv([['Day', 'Time in Nepal', 'What', 'Details'], ...lines]),
      isAll: rows.length < most,
    }
  },
})
