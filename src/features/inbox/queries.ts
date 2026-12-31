import 'server-only'
import { must } from '@/lib/db/must'
import { sessionDb } from '@/lib/db/session'

const only = { count: 'exact', head: true } as const

/** What still waits for an admin, for the three parts of the inbox. */
export async function inboxCounts() {
  const db = await sessionDb()
  const [requests, messages, waiting] = await Promise.all([
    db.from('join_requests').select('id', only).eq('state', 'new'),
    db.from('messages').select('id', only).eq('state', 'new'),
    db.from('join_waiting_list').select('public_id', only).is('told_at', null),
  ])
  must(requests)
  must(messages)
  must(waiting)
  return {
    requests: requests.count ?? 0,
    messages: messages.count ?? 0,
    waiting: waiting.count ?? 0,
  }
}

export type EmailState = 'waiting' | 'sent' | 'bounced' | 'unknown' | 'failed'

/** By the key of the job in the queue, such as `join_answer/12`. */
export async function emailStates(keys: string[]) {
  if (keys.length === 0) return new Map<string, EmailState>()
  const db = await sessionDb()
  const rows = must(await db.rpc('email_states', { p_keys: keys }))
  return new Map(rows.map(({ key, state }) => [key, state as EmailState]))
}
