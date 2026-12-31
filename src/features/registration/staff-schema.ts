import { z } from 'zod'
import { oneLine } from '@/lib/plain-text'
import { emailField, longTextField, nameField } from '@/lib/person-fields'

const event = z.int().positive()
const requestId = z.uuid('Load the page again and try once more.')

export const addSchema = z.strictObject({ event, requestId, name: nameField, email: emailField })
export const removeSchema = z.strictObject({ id: z.int().positive(), event })
export const downloadSchema = z.strictObject({
  event,
  password: z.string().min(1, 'Type your password.').max(200),
})

export const audiences = {
  seat: 'Everyone coming',
  waiting: 'Everyone waiting for a seat',
  everyone: 'Everyone coming or waiting',
  came: 'Everyone who came',
}
export type Audience = keyof typeof audiences

const words = {
  event,
  subject: z
    .string()
    .transform(oneLine)
    .pipe(z.string().min(1, 'Write a subject.').max(120, 'Use at most 120 letters.')),
  message: longTextField(4000).pipe(z.string().min(1, 'Write a message.')),
}
export const testSchema = z.strictObject(words)
export const writeSchema = z.strictObject({
  ...words,
  requestId,
  to: z.enum(Object.keys(audiences) as [Audience, ...Audience[]], 'Choose who gets it.'),
})
