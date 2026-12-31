import 'server-only'
import { env } from '../env'

/** The mailbox of the club that sends the rest of a full day. Null without its settings: no button. */
export function clubMailbox() {
  if (env.OUTLOOK_USER) return 'Outlook' as const
  if (env.GMAIL_USER && env.GMAIL_APP_PASSWORD) return 'Gmail' as const
  return null
}
export type MailboxName = NonNullable<ReturnType<typeof clubMailbox>>
