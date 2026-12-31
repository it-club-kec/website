'use server'

import { publicAction } from '@/lib/action'
import { must } from '@/lib/db/must'
import { messageSchema } from './schema'

export const sendMessage = publicAction({
  name: 'message.send',
  input: messageSchema,
  limits: ({ email }, address) => [
    { key: `email:${email}`, max: 5, seconds: 60 * 60 },
    { key: `address:${address}`, max: 300, seconds: 60 * 60 },
  ],
  run: async ({ values, db }) => {
    must(
      await db.rpc('message_send', {
        p_request_id: values.requestId,
        p_name: values.name,
        p_email: values.email,
        p_about: values.about,
        p_body: values.message,
      }),
    )
    return { result: 'sent' as const }
  },
})
