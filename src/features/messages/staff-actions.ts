'use server'

import { refresh } from 'next/cache'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { DatabaseError, must } from '@/lib/db/must'
import type { SessionDb } from '@/lib/db/session'
import type { TablesUpdate } from '@/lib/db/types'
import { doneSchema, giveSchema, replySchema } from './staff-schema'

export const replyToMessage = staffAction({
  name: 'message.reply',
  right: 'inbox',
  input: replySchema,
  run: async ({ values: { id, reply }, db }) => {
    if (!must(await db.rpc('message_reply', { p_id: id, p_reply: reply }))) {
      throw new ActionProblem(
        'refused',
        'Somebody else answered this message already. Load the page again to see their answer.',
      )
    }
    refresh()
  },
})

async function change(db: SessionDb, id: number, fields: TablesUpdate<'messages'>) {
  const rows = must(await db.from('messages').update(fields).eq('id', id).select('id'))
  if (rows.length === 0) throw new ActionProblem('refused', 'This message is not there any more.')
  refresh()
}

/** Only somebody with the inbox can look after a message. The database checks it. */
export const giveMessage = staffAction({
  name: 'message.give',
  right: 'inbox',
  input: giveSchema,
  run: async ({ values: { id, to }, db }) => {
    try {
      await change(db, id, { assigned_to: to })
    } catch (error) {
      if (!(error instanceof DatabaseError) || error.message !== 'not_an_admin') throw error
      throw new ActionProblem('invalid', undefined, {
        to: 'This person cannot open the inbox any more. Choose someone else.',
      })
    }
  },
})

/** A message that is opened again waits for an answer, or keeps the one it has. */
export const setMessageDone = staffAction({
  name: 'message.done',
  right: 'inbox',
  input: doneSchema,
  run: async ({ values: { id, done }, db }) => {
    const row = must(await db.from('messages').select('reply').eq('id', id).maybeSingle())
    await change(db, id, { state: done ? 'done' : row?.reply ? 'answered' : 'new' })
  },
})
