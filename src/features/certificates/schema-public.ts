import { z } from 'zod'

/** What stands on the paper, however somebody types it: small letters, spaces or no lines. */
export const numberField = z
  .string()
  .max(60, 'This is not a certificate number.')
  .transform((typed) => {
    const letters = typed.toUpperCase().replace(/[^0-9A-Z]/g, '')
    return letters.replace(/^(.{4})(.{4})(.{2})$/, '$1-$2-$3')
  })
  .pipe(z.string().regex(/^[A-Z]{2}\d{2}-[0-9A-Z]{4}-[0-9A-Z]{2}$/, 'It looks like WS27-7K4M-Q9.'))

export const checkSchema = z.strictObject({ number: numberField })
export const linkSchema = z.strictObject({
  id: z.string().max(20),
  version: z.int().positive(),
  code: z.string().max(100),
})

export type Checked = { number: string; name: string; event: string; date: string }
export type CheckedPublic = Checked & { slug: string | null }
