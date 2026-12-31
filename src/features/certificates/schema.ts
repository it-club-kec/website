import { z } from 'zod'
import { designKeys } from '@/lib/certificates/designs'
import { emailField, longTextField, nameField } from '@/lib/person-fields'
import { oneLine } from '@/lib/plain-text'
import { mostBytes } from '@/features/media/limits'
import { type Kind, kinds } from './group'
import { mostNames } from './names'

const id = z.int().positive()
const version = z.int().positive()
const kind = z.enum(Object.keys(kinds) as [Kind, ...Kind[]], 'Choose one.')
const upTo = (max: number) =>
  z
    .string()
    .max(max * 4, `Use at most ${max} letters.`)
    .transform(oneLine)
    .pipe(z.string().max(max, `Use at most ${max} letters.`))
const day = z.iso
  .date('Choose a date.')
  .refine((value) => value >= '2010-01-01' && value < '2100-01-01', 'Check the year.')

const paper = {
  design: z.enum(designKeys, 'Choose a design.'),
  title: upTo(120),
  from: day.optional(),
  date: day,
  length: upTo(40),
  sentence: upTo(400),
  signatures: z.array(z.string().regex(/^\d{1,15}$/)).max(3, 'Choose at most 3.'),
}

export const pictureSchema = z.strictObject({ ...paper, date: day.optional().catch(undefined) })

export const detailsSchema = z
  .strictObject({
    ...paper,
    id: id.optional(),
    version: version.optional(),
    kind,
    event: z.string().regex(/^\d{0,15}$/),
    label: upTo(40),
    projectUrl: z.string().trim().max(300, 'This link is too long.'),
  })
  .superRefine((values, context) => {
    const wrong = (path: string, message: string) =>
      context.addIssue({ code: 'custom', path: [path], message })
    if (values.kind === 'event' && !values.event) wrong('event', 'Choose the event.')
    if (values.kind !== 'event' && !values.title) wrong('title', 'Fill this in.')
    if (values.kind !== 'contribution') return
    if (!values.from) wrong('from', 'Choose a date.')
    else if (values.from > values.date) wrong('date', 'The last day is before the first.')
    if (values.projectUrl && !/^https:\/\/[^\s/]+\.\S+$/.test(values.projectUrl)) {
      wrong('projectUrl', 'Write the whole address, starting with https://.')
    }
  })

export const designSchema = z.strictObject({ id, design: paper.design })

export const addNamesSchema = z.strictObject({
  group: id,
  requestId: z.uuid('Load the page again and try once more.'),
  people: z
    .array(z.strictObject({ name: nameField, email: emailField.or(z.literal('')) }))
    .min(1, 'There is nobody to add.')
    .max(mostNames, `One group holds at most ${mostNames} people.`),
})
export const findSchema = z.strictObject({
  words: upTo(200).pipe(z.string().min(1, 'Write a part of the name.')),
})
/** The button for the club’s mailbox is the same one that events have, and it says `id`. */
export const groupIdSchema = z.strictObject({ id })
export const groupSchema = z.strictObject({ group: id })
/** `all` also takes those who have a seat and were not checked in. */
export const checkedInSchema = z.strictObject({ group: id, all: z.boolean() })
export const oneSchema = z.strictObject({ group: id, id })
export const correctSchema = z.strictObject({
  group: id,
  id,
  name: nameField,
  email: emailField.or(z.literal('')),
})

export const mostTestAddresses = 5
export const testSchema = z.strictObject({
  group: id,
  version,
  subject: upTo(120).pipe(z.string().min(1, 'Write a subject.')),
  message: longTextField(2000).pipe(z.string().min(1, 'Write a message.')),
  to: z
    .string()
    .max(1500)
    .transform((value) => [...new Set(value.split(/[\s,;]+/).filter(Boolean))])
    .pipe(
      z
        .array(emailField)
        .min(1, 'Write at least one address.')
        .max(mostTestAddresses, `Use at most ${mostTestAddresses} addresses.`),
    ),
})
export const acceptSchema = z.strictObject({ group: id, version })
export const addressSchema = z.strictObject({ email: emailField })

const password = z.string().min(1, 'Type your password.').max(200)
export const approveSchema = z.strictObject({
  group: id,
  hash: z.string().regex(/^[0-9a-f]{64}$/),
  send: z.boolean(),
  password,
})
export const unlockSchema = z.strictObject({ group: id, password })
export const oneCertificateSchema = z.strictObject({ id, version })
export const sendAgainSchema = z.strictObject({ id, version, email: emailField })

const picture = z
  .instanceof(File, { message: 'Choose a picture of the signature.' })
  .refine(({ size }) => size > 0 && size <= mostBytes, 'Choose a smaller picture.')
const agreed = z.literal(true, 'Ask the person first, in writing.')
const line = (words: string) => upTo(60).pipe(z.string().min(1, words))
export const newSignatureSchema = z.strictObject({
  name: line('Write the name.'),
  title: line('Write what they do.'),
  file: picture,
  agreed,
  password,
})
export const newPictureSchema = z.strictObject({ id, file: picture, agreed, password })
export const removeSignatureSchema = z.strictObject({ id })
