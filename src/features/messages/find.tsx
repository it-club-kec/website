'use server'

import { staffAction } from '@/lib/action'
import { rightNow } from '@/lib/made-at'
import { findLimit, findSchema } from '@/lib/search-schema'
import { MessageRows } from './message-rows'
import { findMessages, inboxPeople } from './staff'

export const findInMessages = staffAction({
  name: 'message.find',
  right: 'inbox',
  input: findSchema,
  limit: findLimit,
  run: async ({ values: { words } }) => {
    const [{ rows, found }, people, now] = await Promise.all([
      findMessages(words),
      inboxPeople(),
      rightNow(),
    ])
    return { words, found, list: <MessageRows rows={rows} people={people} now={now} /> }
  },
})
