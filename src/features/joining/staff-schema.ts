import { z } from 'zod'
import { momentField } from '@/lib/moment-field'
import { longTextField } from '@/lib/person-fields'

export const answerSchema = z.strictObject({
  id: z.int(),
  accept: z.boolean(),
  reply: longTextField(2000).pipe(z.string().min(1, 'Write a short answer.')),
})

export const openSchema = z.strictObject({ open: z.boolean() })

export const planSchema = z
  .strictObject({
    version: z.int(),
    opens: momentField,
    closes: momentField,
    text: longTextField(300),
  })
  .superRefine(({ opens, closes }, context) => {
    const late = 'This is over already. Choose a later time.'
    const wrong = (path: string, message: string) =>
      context.addIssue({ code: 'custom', path: [path], message })
    if (opens && Date.parse(opens) <= Date.now()) wrong('opens', late)
    if (closes && Date.parse(closes) <= Date.now()) wrong('closes', late)
    else if (opens && closes && Date.parse(closes) <= Date.parse(opens)) {
      wrong('closes', 'It has to close after it opens.')
    }
  })

export const downloadSchema = z.strictObject({
  password: z.string('Write your password.').min(1, 'Write your password.').max(200),
})
