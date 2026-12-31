import { z } from 'zod'
import { longTextField } from '@/lib/person-fields'

export const replySchema = z.strictObject({
  id: z.int(),
  reply: longTextField(4000).pipe(z.string().min(1, 'Write an answer.')),
})

export const giveSchema = z.strictObject({
  id: z.int(),
  /** Empty for nobody. */
  to: z.union([z.uuid('Choose one.'), z.literal('')]).transform((to) => to || null),
})

export const doneSchema = z.strictObject({ id: z.int(), done: z.boolean() })
