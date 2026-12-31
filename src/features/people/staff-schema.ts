import { z } from 'zod'
import {
  clothesColors,
  clothesKinds,
  extras,
  faces,
  glassesKinds,
  hairColors,
  hairs,
} from '@/components/art/yak-style'
import { mostBytes } from '@/features/media/limits'
import { pictureId } from '@/features/media/schema'
import { emailField, nameField } from '@/lib/person-fields'
import { oneLine } from '@/lib/plain-text'
import { githubLink, linkedinLink } from '@/lib/profile-links'

const id = z.int().positive()
const oneOf = <T extends string>(list: readonly { value: T }[]) =>
  z.enum(
    list.map(({ value }) => value),
    'Choose one.',
  )
const line = (max: number, missing?: string) => {
  const text = z.string().max(max, `Use at most ${max} letters.`)
  return z
    .string()
    .max(max * 2, `Use at most ${max} letters.`)
    .transform(oneLine)
    .pipe(missing ? text.min(1, missing) : text)
}

const place = z.strictObject({
  year: z
    .string()
    .regex(/^\d{1,15}$/, 'Choose a year.')
    .transform(Number),
  title: line(80, 'Write what they do.'),
  group: line(60, 'Write a group.'),
})

export const personSchema = z.strictObject({
  /** Null for a new one. */
  id: id.nullable(),
  version: z.int().nonnegative(),
  /** One for each open form, so a new person sent twice is made once. */
  requestId: z.uuid(),
  name: nameField,
  hair: oneOf(hairs),
  hairColor: oneOf(hairColors),
  clothes: oneOf(clothesKinds),
  clothesColor: oneOf(clothesColors),
  face: oneOf(faces),
  lashes: z.boolean(),
  glasses: oneOf(glassesKinds),
  extra: oneOf(extras),
  photoId: pictureId,
  quote: line(200),
  github: githubLink,
  linkedin: linkedinLink,
  email: z.union([
    z
      .string()
      .trim()
      .length(0)
      .transform(() => null),
    emailField,
  ]),
  places: z
    .array(place)
    .max(50)
    .superRefine((places, context) => {
      places.forEach(({ year }, index) => {
        if (places.findIndex((other) => other.year === year) < index) {
          context.addIssue({
            code: 'custom',
            path: [index, 'year'],
            message: 'This year is there already. One line per year.',
          })
        }
      })
    }),
})

export const takeDownSchema = z.strictObject({
  id,
  what: z.enum(['photo', 'person'], 'Choose one.'),
})

export const photoSchema = z.strictObject({
  id,
  photo: z
    .file('Choose a photo.')
    .min(1, 'This file is empty.')
    .max(mostBytes, 'This photo is too large. Use a smaller one.'),
})

export const addYearSchema = z.strictObject({
  year: z
    .string()
    .trim()
    .regex(/^\d\d[/-]\d\d$/, 'Choose a year.')
    .refine((text) => Number(text.slice(3)) === (Number(text.slice(0, 2)) + 1) % 100, {
      error: 'Choose a year.',
    })
    .transform((text) => text.replace('/', '-')),
  from: z
    .string()
    .regex(/^\d{0,15}$/)
    .transform((text) => (text ? Number(text) : undefined)),
})

export const yearSchema = z.strictObject({ id })
export const showYearSchema = z.strictObject({ id, version: z.int(), show: z.boolean() })
export const orderSchema = z.strictObject({
  id,
  version: z.int(),
  members: z.array(id).max(500),
})
