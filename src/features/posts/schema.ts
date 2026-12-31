import { z } from 'zod'
import { coverKey, pictureId } from '@/features/media/schema'
import { blockSchema, blocksField, storable } from '@/lib/blocks'
import { levels, postStates, themes } from './draft'
import { noteKinds } from './review'

const id = z.int().positive()
/** How many open "Fix this" notes the person saw before they pressed Publish. */
const openFixesSchema = z.int().nonnegative()
/** Unicode has letters without a shape. A title of only those is an empty line in every list. */
const somethingToSee = /[^\s\p{C}\p{Z}\p{Default_Ignorable_Code_Point}]/u

export const savePostSchema = z
  .strictObject({
    /** Null for a new one. */
    id: id.nullable(),
    /** Who typed this. Another person can log in while the page is open. */
    writer: z.uuid(),
    version: z.int().nonnegative(),
    kind: z.enum(['guide', 'article']),
    title: z
      .string()
      .overwrite(storable)
      .trim()
      .regex(somethingToSee, 'Write a title.')
      .max(160, 'Use at most 160 characters.'),
    summary: z.string().overwrite(storable).trim().max(300, 'Use at most 300 characters.'),
    slug: z
      .string()
      .trim()
      .max(80, 'Use at most 80 characters.')
      .regex(
        /^[a-z0-9]+(-[a-z0-9]+)*$/,
        'Use small letters, numbers and dashes, like your-first-ctf.',
      ),
    theme: z.string(),
    level: z.enum(levels, 'Choose one.').default('all'),
    coverKey,
    coverId: pictureId,
    blocks: blocksField,
    then: z.enum(['save', 'review', 'publish']),
    /** The page saves by itself, nobody pressed a button. */
    quiet: z.boolean().default(false),
    /** The state that the form shows. */
    opened: z.enum(postStates),
    /** Notes whose better words are in this text now. */
    used: z.array(id).max(300).default([]),
    openFixes: openFixesSchema.default(0),
  })
  .refine(({ kind, theme }) => (themes[kind] as readonly string[]).includes(theme), {
    path: ['theme'],
    error: 'Choose one.',
  })

export const postSchema = z.strictObject({ id })

/** `version` is what the reviewer read. */
const read = { id, version: z.int().positive() }
export const publishPostSchema = z.strictObject({
  ...read,
  openFixes: openFixesSchema,
  /** The descriptions of the pictures, by ID. A new one does not make a new version of the post. */
  pictures: z.record(z.string().regex(/^\d{1,15}$/), z.string().max(300)),
})
export const askForChangesSchema = z.strictObject({
  ...read,
  words: z.string().overwrite(storable).trim().max(1_000, 'Use at most 1,000 characters.'),
})

const noteWords = {
  kind: z.enum(noteKinds, 'Choose one.'),
  words: z
    .string()
    .overwrite(storable)
    .trim()
    .regex(somethingToSee, 'Write your note.')
    .max(1_000, 'Use at most 1,000 characters.'),
  better: z.string().overwrite(storable).trim().max(5_000, 'Use at most 5,000 characters.'),
}
export const addNoteSchema = z.strictObject({
  ...read,
  /** The block as the reviewer read it. Null for a note about the whole article. */
  block: blockSchema.nullable(),
  ...noteWords,
})
export const changeNoteSchema = z.strictObject({ id, ...noteWords })
export const noteSchema = z.strictObject({ id })
export const answerNoteSchema = z.strictObject({ id, answer: z.enum(['done', 'kept']) })
