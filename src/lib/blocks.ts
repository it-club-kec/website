import { z } from 'zod'
import { linkShape } from './link-shape'
import { storable } from './storable'

export { storable }

export const safeLink = z.string().max(500).regex(linkShape, 'Start with https:// or /')

const upTo = (max: number) => z.string().trim().max(max, `Use at most ${max} characters.`)
const words = (max: number) => upTo(max).min(1, 'Fill this in.')

const span = z.strictObject({
  text: z.string().min(1).max(5_000, 'This text is too long. Split it in two.'),
  bold: z.literal(true).optional(),
  italic: z.literal(true).optional(),
  code: z.literal(true).optional(),
  link: safeLink.optional(),
})
const richText = z
  .array(span)
  .min(1, 'Fill this in.')
  .max(200, 'This text is too long. Split it in two.')

/** Notes of a review hang on it. The posts table gives one to every block that comes without. */
const id = z.int().positive().optional()

export const blockSchema = z.discriminatedUnion('type', [
  z.strictObject({ id, type: z.literal('text'), text: richText }),
  z.strictObject({ id, type: z.literal('heading'), text: words(160) }),
  z.strictObject({
    id,
    type: z.literal('list'),
    ordered: z.boolean(),
    items: z.array(richText).min(1, 'Fill this in.').max(50, 'Use at most 50 points.'),
  }),
  z.strictObject({
    id,
    type: z.literal('quote'),
    text: words(500),
    name: upTo(80),
    about: upTo(80),
  }),
  z.strictObject({
    id,
    type: z.literal('code'),
    title: upTo(80),
    code: z.string().min(1, 'Fill this in.').max(20_000, 'This code is too long. Split it in two.'),
  }),
  z.strictObject({
    id,
    type: z.literal('image'),
    mediaId: z.number().int().positive(),
    caption: upTo(200),
  }),
  z.strictObject({
    id,
    type: z.literal('note'),
    tone: z.enum(['info', 'success', 'warning', 'danger']),
    title: words(80),
    text: words(500),
  }),
  z.strictObject({ id, type: z.literal('question'), question: words(160), answer: words(1_000) }),
])

export const blocksSchema = z
  .array(blockSchema)
  .max(300, 'This is too long. Use at most 300 blocks.')

/** At least the bytes that Postgres needs for it. The tables take blocks under 500,000. */
function room(value: unknown): number {
  if (typeof value === 'string') return 4 + Buffer.byteLength(value)
  if (typeof value !== 'object' || value === null) return 16
  const parts = Array.isArray(value) ? value : Object.entries(value).flat()
  return parts.reduce<number>((sum, part) => sum + room(part), 12)
}

const tooLong = 'This is too long. Split it in two.'

/** `Writer` sends its blocks as text in one hidden input, so a form can carry them. */
export const blocksField = z
  .string()
  .max(600_000, tooLong)
  .transform((text, context): unknown => {
    try {
      return JSON.parse(text, (_, value: unknown) =>
        typeof value === 'string' ? storable(value) : value,
      )
    } catch {
      context.addIssue({
        code: 'custom',
        message: 'We could not read this text. Load the page again.',
      })
      return z.NEVER
    }
  })
  .pipe(blocksSchema.refine((blocks) => room(blocks) < 500_000, tooLong))
export type Block = z.infer<typeof blockSchema>
export type RichText = z.infer<typeof richText>

/** One broken block must not take the whole page down, so it is left out. */
export function readBlocks(stored: unknown): Block[] {
  if (!Array.isArray(stored)) return []
  return stored.flatMap((one) => {
    const result = blockSchema.safeParse(one)
    return result.success ? [result.data] : []
  })
}
