import { z } from 'zod'
import { blocksField } from '@/lib/blocks'
import { linkShape } from '@/lib/link-shape'
import { oneLine } from '@/lib/plain-text'
import { isTaken } from './page-words'

const id = z.int().positive()

export const savePageSchema = z.strictObject({
  /** Null for a new one. */
  id: id.nullable(),
  version: z.int().nonnegative(),
  /** What the form showed. Saving a draft must not change a page that is on the site by now. */
  was: z.enum(['draft', 'published']),
  then: z.enum(['save', 'publish']),
  title: z
    .string()
    .max(240, 'Use at most 120 letters.')
    .transform(oneLine)
    .pipe(z.string().min(1, 'Write a title.').max(120, 'Use at most 120 letters.')),
  slug: z
    .string()
    .trim()
    .max(80, 'Use at most 80 letters.')
    .regex(
      /^[a-z0-9]+([/-][a-z0-9]+)*$/,
      'Use small letters, numbers and dashes, like house-rules.',
    )
    .refine((slug) => !isTaken(slug), 'The site has a page of its own there. Choose another one.'),
  inMenu: z.enum(['', 'on']).transform((on) => on === 'on'),
  blocks: blocksField,
})

export const pageIdSchema = z.strictObject({ id })

const ownPath = (text: string) => text.startsWith('/') && linkShape.test(text) && !/[?#]/.test(text)

export const addressSchema = z
  .strictObject({
    from: z
      .string()
      .trim()
      .max(200, 'This address is too long.')
      .transform((text) => (text.length > 1 ? text.replace(/\/+$/, '') : text))
      .refine((text) => ownPath(text) && text !== '/', 'Start with /, like /discord-rules.'),
    to: z
      .string()
      .trim()
      .max(200, 'This address is too long.')
      .refine(
        (text) => text.startsWith('/') && linkShape.test(text),
        'Start with /. It has to be a page of this site.',
      ),
  })
  .refine(({ from, to }) => from !== to, { path: ['to'], error: 'Choose a different address.' })
