import { z } from 'zod'
import { emailField, longTextField, nameField } from '@/lib/person-fields'

/** What a message is about, for the form and for the inbox. */
export const messageTopics = {
  question: 'A question',
  event: 'An event',
  certificate: 'A certificate',
  partner: 'Working together',
  photo: 'A photo of me',
  other: 'Something else',
} as const
export type MessageTopic = keyof typeof messageTopics

const topics = Object.keys(messageTopics) as [MessageTopic, ...MessageTopic[]]

export const messageSchema = z.strictObject({
  requestId: z.uuid('Load the page again and try once more.'),
  name: nameField,
  email: emailField,
  about: z.enum(topics, 'Choose one.'),
  message: longTextField(4000).pipe(z.string().min(1, 'Write your message.')),
})
