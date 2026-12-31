import { z } from 'zod'

export const atOnce = 100

export const sendSchema = z.strictObject({
  event: z.int().positive(),
  scans: z
    .array(
      z.strictObject({
        id: z.uuid(),
        key: z.string().regex(/^[\w-]{43}$/),
        at: z.iso.datetime(),
        undo: z.boolean(),
      }),
    )
    .max(atOnce),
})
export type Sent = z.input<typeof sendSchema>
