import { z } from 'zod'
import { coverKeys } from '@/components/art/cover-keys'
import { mostBytes } from './limits'

const id = z.int().positive()

/** What a `PictureField` sends. Nothing chosen becomes null, ready for the database. */
export const pictureId = z
  .string()
  .regex(/^\d{0,15}$/, 'Choose the picture again.')
  .transform((text) => (text ? Number(text) : null))
export const coverKey = z.enum(coverKeys, 'Choose a cover.')

const words = z.string().trim().max(300, 'Use at most 300 characters.')
const missing = 'Say in a few words what the picture shows.'

export const uploadSchema = z
  .strictObject({
    file: z
      .file('Choose a picture.')
      .min(1, 'This file is empty.')
      .max(mostBytes, 'This picture is too large. Use a smaller one.'),
    alt: words,
    bucket: z.enum(['site', 'gallery']).default('site'),
  })
  .refine(({ alt, bucket }) => bucket === 'gallery' || alt, { path: ['alt'], error: missing })

export const describeSchema = z.strictObject({
  id,
  version: z.int().positive(),
  alt: words.min(1, missing),
})
export const pictureSchema = z.strictObject({ id })
export const findSchema = z.strictObject({
  text: z.string().trim().max(100),
  before: id.optional(),
})
