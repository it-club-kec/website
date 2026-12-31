import { z } from 'zod'
import { linkShape } from './link-shape'
import { oneLine } from './plain-text'

/** The words on a button and where it leads, for a `strictObject`. Empty becomes null. */
export const buttonFields = {
  button: z
    .string()
    .max(80, 'Use at most 40 letters.')
    .transform(oneLine)
    .pipe(z.string().max(40, 'Use at most 40 letters.'))
    .transform((text) => text || null),
  link: z
    .string()
    .trim()
    .max(500, 'This address is too long.')
    .refine((text) => !text || (linkShape.test(text) && !text.startsWith('mailto:')), {
      error: 'Start with / for a page of this site, or with https:// for another one.',
    })
    .transform((text) => text || null),
}

/** A button needs both, so the empty one is named. */
export function needsBoth(
  { button, link }: { button: string | null; link: string | null },
  context: z.RefinementCtx,
) {
  if ((button === null) === (link === null)) return
  context.addIssue({
    code: 'custom',
    path: [button ? 'link' : 'button'],
    message: button ? 'Say where the button leads.' : 'Write what the button says.',
  })
}
