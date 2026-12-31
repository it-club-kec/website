import { z } from 'zod'
import { emailField, longTextField, nameField } from '@/lib/person-fields'
import { oneLine } from '@/lib/plain-text'
import { filters, interests, type Filter, type Interest } from './contact'

const shortField = (most: number) =>
  z
    .string()
    .max(most * 5, `Use at most ${most} letters.`)
    .transform(oneLine)
    .pipe(z.string().max(most, `Use at most ${most} letters.`))

export const phoneField = z
  .string()
  .max(60, 'Write one phone number, like 9800000000.')
  .transform((phone) => oneLine(phone).replace(/[\s().-]/g, ''))
  .pipe(z.string().regex(/^(\+?[0-9]{6,15})?$/, 'Write one phone number, like 9800000000.'))

const interestKeys = Object.keys(interests) as [Interest, ...Interest[]]
const interestField = z
  .array(z.enum(interestKeys, 'Choose from the list.'))
  .max(interestKeys.length)

/**
 * For the schema of a public form with a `NewsTick`: `z.strictObject({ ..., ...newsFields })`.
 * The names start with "news", so they never meet a field of the form itself.
 */
export const newsFields = {
  news: z.boolean().optional(),
  newsPhone: phoneField.optional(),
  newsCollege: shortField(80).optional(),
  newsClass: shortField(40).optional(),
  newsInterests: interestField.optional(),
}
type NewsSchema = z.ZodObject<typeof newsFields>
export type News = z.output<NewsSchema>
export type NewsInput = z.input<NewsSchema>

const details = {
  name: nameField,
  phone: phoneField,
  college: shortField(80),
  class: shortField(40),
  interests: interestField,
}
const agreed = z.literal(true, 'Only add people who said yes.')
const password = z.string().min(1, 'Write your password.').max(200)

export const addSchema = z.strictObject({ ...details, email: emailField, agreed })
export const changeSchema = z.strictObject({
  ...details,
  id: z.int().positive(),
  version: z.int().positive(),
})
export const deleteSchema = z.strictObject({ id: z.int().positive(), keepOut: z.boolean() })
export const downloadSchema = z.strictObject({ password })

export const mostPeople = 1000
export const knownSchema = z.strictObject({ emails: z.array(emailField).max(mostPeople) })
export const importSchema = z.strictObject({
  agreed,
  from: shortField(200),
  people: z
    .array(
      z.strictObject({
        name: nameField,
        email: emailField,
        phone: phoneField,
        college: shortField(80),
        class: shortField(40),
      }),
    )
    .min(1, 'There is nobody in this list.')
    .max(mostPeople, `Import at most ${mostPeople} people at once.`),
})

const letter = {
  event: z.coerce.number('Choose an event.').int().positive('Choose an event.'),
  subject: z
    .string()
    .max(500, 'Use at most 120 letters.')
    .transform(oneLine)
    .pipe(z.string().min(1, 'Write a subject.').max(120, 'Use at most 120 letters.')),
  words: longTextField(2000).pipe(z.string().min(1, 'Write a few words.')),
}
export const letterSchema = z.strictObject(letter)
export const inviteSchema = z.strictObject({
  ...letter,
  requestId: z.uuid(),
  to: z.enum(Object.keys(filters) as [Filter, ...Filter[]], 'Choose who gets it.'),
  people: z.int().positive('There is nobody in this group.'),
})

export const findSchema = z.strictObject({
  show: z.enum(Object.keys(filters) as [Filter, ...Filter[]]),
  words: z.string().trim().min(1, 'Write a name, an email, a college or a class.').max(100),
})

export const yesSchema = z.strictObject({
  id: z.uuid('This link is not complete.'),
  version: z.int().positive('This link is not complete.'),
  code: z.string().min(1, 'This link is not complete.').max(100, 'This link is not complete.'),
})
export const leaveSchema = z.strictObject({
  id: z.uuid('This link is not complete.'),
  version: z.int().refine((version) => version === 1, 'This link is not complete.'),
  code: z.string().min(1, 'This link is not complete.').max(100, 'This link is not complete.'),
})
