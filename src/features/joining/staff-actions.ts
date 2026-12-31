'use server'

import { refresh } from 'next/cache'
import { logInAgain } from '@/features/account/login-server'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { clearCache, tags } from '@/lib/cache'
import { toCsv } from '@/lib/csv'
import { must } from '@/lib/db/must'
import { formatDay, nepalDay } from '@/lib/time'
import { joiningNow, waitingPeople } from './staff'
import { answerSchema, downloadSchema, openSchema, planSchema } from './staff-schema'

export const answerRequest = staffAction({
  name: 'joining.answer',
  right: 'inbox',
  input: answerSchema,
  run: async ({ values: { id, accept, reply }, db }) => {
    const counted = must(
      await db.rpc('join_decide', { p_id: id, p_accept: accept, p_reply: reply }),
    )
    if (!counted) {
      throw new ActionProblem(
        'refused',
        'Somebody else answered this request already. Load the page again to see their answer.',
      )
    }
    refresh()
  },
})

/** Opening tells everybody on the waiting list, each person once. */
export const setJoining = staffAction({
  name: 'joining.set',
  right: 'inbox',
  input: openSchema,
  run: async ({ values: { open }, db }) => {
    must(await db.rpc('joining_set', { p_open: open }))
    clearCache(tags.site())
    refresh()
  },
})

export const savePlan = staffAction({
  name: 'joining.plan',
  right: 'inbox',
  input: planSchema,
  run: async ({ values: { version, opens, closes, text }, db }) => {
    if (opens && (await joiningNow(db)).isOpen) {
      throw new ActionProblem('refused', 'Joining is open already. Load the page again.')
    }
    const answer = await db
      .from('site_settings')
      .update({
        joining_opens_at: opens,
        joining_closes_at: closes,
        joining_closed_text: text,
        version,
      })
      .eq('id', 1)
    const saved = answer.error?.message !== 'stale_version'
    if (saved) {
      must(answer)
      clearCache(tags.site())
      refresh()
    }
    const { version: latest, plan } = await joiningNow(db)
    return { saved, version: latest, current: plan }
  },
})

const most = 1000

export const waitingListFile = staffAction({
  name: 'joining.download',
  right: 'inbox',
  input: downloadSchema,
  limit: { max: 10, seconds: 10 * 60 },
  run: async ({ values: { password }, staff, db }) => {
    const { auth } = await logInAgain(staff.email, password, 'password')
    await auth.signOut({ scope: 'local' })
    must(await db.rpc('waiting_list_taken'))
    const rows: (string | number)[][] = [['No.', 'Email', 'Asked on', 'Status']]
    for (let from = 0; ; from += most) {
      const { people } = await waitingPeople(from, most)
      for (const { number, email, askedAt, told } of people) {
        rows.push([number, email, formatDay(askedAt), told ? 'Told' : 'Waiting'])
      }
      if (people.length < most) break
    }
    return { name: `joining-waiting-list-${nepalDay(Date.now())}.csv`, text: toCsv(rows) }
  },
})
