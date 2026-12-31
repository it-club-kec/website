import { z } from 'zod'
import { momentField } from '@/lib/moment-field'
import { oneLine } from '@/lib/plain-text'

const most = 'Use at most 40 letters.'
const someWords = z
  .string('Write a few words.')
  .max(400, most)
  .transform(oneLine)
  .pipe(z.string().min(1, 'Write a few words.').max(40, most))

const edition = z
  .string('Write a number like 4.0.')
  .max(100, 'Use at most 12 letters.')
  .transform(oneLine)
  .pipe(
    z
      .string()
      .max(12, 'Use at most 12 letters.')
      .regex(
        /^([A-Za-z0-9]([A-Za-z0-9. ]*[A-Za-z0-9])?)?$/,
        'Use letters, numbers, dots and spaces, like 4.0.',
      ),
  )

const versions = {
  nextVersion: z.int().positive(),
  edition,
}
const planned = {
  ...versions,
  festival: z.int().positive(),
  /** What the form showed. Null when nobody had set anything yet. */
  version: z.int().positive().nullable(),
  after: someWords,
}
const countdown = { ...planned, state: z.literal('countdown'), details: z.boolean() }

/** What visitors see on /dristi: nothing certain yet, a countdown, or everything. */
export const stateSchema = z.discriminatedUnion('state', [
  z.strictObject({
    ...versions,
    state: z.literal('unsure'),
    line: z
      .string()
      .max(1000, 'Use at most 160 letters.')
      .transform(oneLine)
      .pipe(z.string().max(160, 'Use at most 160 letters.')),
  }),
  z.discriminatedUnion('own', [
    z.strictObject({
      ...countdown,
      own: z.literal(true),
      to: momentField.refine((time) => time !== null, 'Choose a date and a time.'),
      words: someWords,
    }),
    z.strictObject({ ...countdown, own: z.literal(false) }),
  ]),
  z.strictObject({ ...planned, state: z.literal('on') }),
])
export type DristiState = z.infer<typeof stateSchema>['state']
