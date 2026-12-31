import { z } from 'zod'
import { buttonFields, needsBoth } from '@/lib/button-fields'
import { momentField } from '@/lib/moment-field'
import { longTextField } from '@/lib/person-fields'
import { oneLine } from '@/lib/plain-text'

const id = z.int().positive()
const line = (max: number) =>
  z
    .string()
    .max(max * 2, `Use at most ${max} letters.`)
    .transform(oneLine)
    .pipe(z.string().max(max, `Use at most ${max} letters.`))

const issue = (context: z.RefinementCtx, path: string, message: string) =>
  context.addIssue({ code: 'custom', path: [path], message })
const late = (at: string | null) => at !== null && Date.parse(at) <= Date.now()

export const noticeSchema = z
  .strictObject({
    /** Null for a new one. */
    id: id.nullable(),
    version: z.int().nonnegative(),
    /** One for each open form, so a new notice sent twice is made once. */
    requestId: z.uuid(),
    /** What the form showed. Saving a draft must not change a notice that is on Home by now. */
    was: z.enum(['draft', 'published']),
    then: z.enum(['save', 'publish']),
    title: line(80).pipe(z.string().min(1, 'Write a title.')),
    message: longTextField(400).pipe(z.string().min(1, 'Write a message.')),
    ...buttonFields,
    starts: momentField,
    ends: momentField,
  })
  .superRefine((notice, context) => {
    needsBoth(notice, context)
    const { starts, ends, then } = notice
    if (!starts) issue(context, 'starts', 'Choose when it starts.')
    if (!ends) issue(context, 'ends', 'Choose when it ends.')
    else if (then === 'publish' && late(ends)) {
      issue(context, 'ends', 'This is over already. Choose a later time.')
    } else if (starts && Date.parse(ends) <= Date.parse(starts)) {
      issue(context, 'ends', 'It has to end after it starts.')
    }
  })

export const noticeIdSchema = z.strictObject({ id })

export const stripSchema = z
  .strictObject({
    version: z.int(),
    shows: z.enum(['event', 'own', 'nothing'], 'Choose one.'),
    label: line(40),
    message: line(160),
    ...buttonFields,
    starts: momentField,
    ends: momentField,
    emptyText: line(160).pipe(z.string().min(1, 'Write a short sentence.')),
  })
  .superRefine((strip, context) => {
    if (strip.shows !== 'own') return
    needsBoth(strip, context)
    const { message, starts, ends } = strip
    if (!message) issue(context, 'message', 'Write a message.')
    if (late(ends)) issue(context, 'ends', 'This is over already. Choose a later time.')
    else if (starts && ends && Date.parse(ends) <= Date.parse(starts)) {
      issue(context, 'ends', 'It has to end after it starts.')
    }
  })
