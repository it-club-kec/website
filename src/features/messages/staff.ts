import 'server-only'
import { emailStates } from '@/features/inbox/queries'
import { must } from '@/lib/db/must'
import { sessionDb } from '@/lib/db/session'
import { mostFound } from '@/lib/search-schema'
import { oneLine } from '@/lib/plain-text'
import { messageTopics, type MessageTopic } from './schema'

export type MessageState = 'new' | 'answered' | 'done'

const atOnce = 20
const topic = (about: string) => messageTopics[about as MessageTopic] ?? messageTopics.other

const read = (row: {
  id: number
  name: string
  about: string
  body: string
  state: string
  assigned_to: string | null
  created_at: string
}) => ({
  id: row.id,
  name: row.name,
  topic: topic(row.about),
  start: oneLine(row.body).slice(0, 140),
  state: row.state as MessageState,
  assignedTo: row.assigned_to,
  createdAt: row.created_at,
})
export type ListedMessage = ReturnType<typeof read>

/** Messages that wait come first. `before` is for the older ones that need nothing any more. */
export async function messageList(before?: number) {
  const db = await sessionDb()
  const columns = 'id, name, about, body, state, assigned_to, created_at' as const
  const newest = { ascending: false } as const
  let handled = db.from('messages').select(columns).neq('state', 'new')
  if (before) handled = handled.lt('id', before)
  const [waiting, others] = await Promise.all([
    before
      ? []
      : db
          .from('messages')
          .select(columns)
          .eq('state', 'new')
          .order('id', newest)
          .limit(100)
          .then(must),
    handled
      .order('id', newest)
      .limit(atOnce + 1)
      .then(must),
  ])
  return {
    waiting: waiting.map(read),
    handled: others.slice(0, atOnce).map(read),
    next: others.length > atOnce ? others[atOnce - 1]?.id : undefined,
  }
}

export async function findMessages(words: string) {
  const db = await sessionDb()
  const rows = must(await db.rpc('messages_find', { p_words: words, p_limit: mostFound }))
  return { rows: rows.map(read), found: rows[0]?.total ?? 0 }
}

export async function oneMessage(id: number) {
  const db = await sessionDb()
  const row = must(
    await db
      .from('messages')
      .select('id, name, email, about, body, state, reply, assigned_to, created_at')
      .eq('id', id)
      .maybeSingle(),
  )
  if (!row) return null
  const key = `message_reply/${id}`
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    topic: topic(row.about),
    body: row.body,
    state: row.state as MessageState,
    reply: row.reply,
    assignedTo: row.assigned_to,
    createdAt: row.created_at,
    emailState: row.reply ? (await emailStates([key])).get(key) : undefined,
  }
}
/** Everybody who may read messages, and who had one before. */
export async function inboxPeople() {
  const db = await sessionDb()
  return must(await db.rpc('inbox_people'))
}
export type OpenMessage = NonNullable<Awaited<ReturnType<typeof oneMessage>>>
