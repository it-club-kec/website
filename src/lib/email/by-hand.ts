import type { EmailContent } from './letter'
import { mimeMessage } from './mime'
import type { Attachment } from './provider'

/** Long addresses do not open in every browser. */
const longest = 6_000

/**
 * Opens Gmail with everything filled in. Nothing is sent before the person there presses "Send".
 * Null when the email is too long: a cut text could lose its private link. Then offer only the file.
 */
export function openInGmail({ to, subject, text }: { to: string } & Omit<EmailContent, 'html'>) {
  const values = { view: 'cm', fs: '1', to, su: subject, body: text }
  const link = `https://mail.google.com/mail/?${new URLSearchParams(values)}`
  return link.length > longest ? null : link
}

/** A file for Outlook, Apple Mail or Thunderbird: a ready email, also with a PDF. */
export const emailDraft = (
  message: { from: string; to: string; attachments?: Attachment[] } & EmailContent,
) => mimeMessage({ ...message, id: '', at: new Date(), isDraft: true })
