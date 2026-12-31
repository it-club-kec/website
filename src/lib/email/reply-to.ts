import 'server-only'
import { env } from '../env'

export type Topic = 'events' | 'joining' | 'messages' | 'certificates' | 'staff'

const topics: Record<string, Topic> = {
  joining_open: 'joining',
  join_answer: 'joining',
  message_reply: 'messages',
  certificate: 'certificates',
  account: 'staff',
  access_answer: 'staff',
  draft_notes: 'staff',
  article_live: 'staff',
}
/** Everything else is about an event. */
export const topicOf = (kind: string): Topic => topics[kind] ?? 'events'

/**
 * Where an answer goes: name+website-joining@gmail.com. Gmail and Outlook deliver it to the mailbox
 * without the part after the plus, so the club can filter by it. Undefined without the setting.
 */
export function replyTo(topic: Topic) {
  const [name, domain] = env.EMAIL_REPLY_TO?.split('@') ?? []
  return name && domain ? `${name}+website-${topic}@${domain}` : undefined
}
