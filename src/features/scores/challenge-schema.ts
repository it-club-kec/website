import { z } from 'zod'
import { blocksField } from '@/lib/blocks'
import { oneLine } from '@/lib/plain-text'
import { makeSlug } from '@/lib/slug'
import { momentField } from './moment'

const id = z.int().positive()
const text = (max: number) =>
  z.string().trim().min(1, 'Fill this in.').max(max, `Use at most ${max} characters.`)

/** People paste the whole address, or write it as it stands on the page. */
const slug = z
  .string()
  .trim()
  .toLowerCase()
  .transform((value) => value.replace(/^(.*\/)?ctf\//, '').replace(/^\/+|\/+$/g, ''))
  .pipe(
    z
      .string()
      .min(1, 'Write a link, like look-behind-the-page.')
      .max(80, 'Use at most 80 characters.')
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use small letters, numbers and dashes.'),
  )

const typed = {
  title: text(80).transform(oneLine),
  slug,
  /** "Reverse engineering" is saved as reverse-engineering. The pages turn it back. */
  category: text(40).transform(makeSlug).pipe(z.string().min(1, 'Use English letters.')),
  points: z.coerce
    .number('Write a number.')
    .int('Write a whole number.')
    .min(1, 'Use 1 or more.')
    .max(10_000, 'Use 10000 or less.'),
  opens: momentField,
  closes: momentField,
  blocks: blocksField,
}
/** What the form holds. */
export type ChallengeValues = {
  [Name in keyof typeof typed]: string
}

export const saveChallengeSchema = z
  .strictObject({
    ...typed,
    event: id,
    id: id.optional(),
    version: id.optional(),
    publish: z.boolean().default(false),
  })
  .refine(({ opens, closes }) => closes > opens, {
    path: ['closes'],
    message: 'It closes before it opens.',
  })
  .transform(({ event, id, version, publish, opens, closes, ...rest }) => ({
    ...{ event, id, version },
    challenge: {
      ...rest,
      opens_at: opens,
      closes_at: closes,
      ...(publish && { state: 'published' }),
    },
  }))

export const changeChallengeSchema = z.strictObject({
  id,
  to: z.enum(['publish', 'take-back', 'delete', 'bring-back']),
})

export const setFlagSchema = z.strictObject({
  challenge: id,
  flag: z.string('Write the flag.').trim().min(1, 'Write the flag.').max(500, 'This is too long.'),
})

const hint = {
  body: text(500),
  /** Empty means now. */
  shown: momentField.optional(),
}
export const addHintSchema = z.strictObject({ ...hint, challenge: id })
/** What the page showed. A hint that somebody else changed since then stays as they left it. */
const was = z.strictObject({ body: z.string().max(500), shownAt: z.string().max(40) })
export const changeHintSchema = z.strictObject({ ...hint, id, was })
export const removeHintSchema = z.strictObject({ id, was })
