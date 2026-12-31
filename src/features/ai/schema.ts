import { z } from 'zod'
import { password } from '@/features/account/schema'
import { clientById } from '@/lib/ai/clients'
import { everyRight } from '@/lib/auth/rights'

/** What an AI tool sends along when it opens the connect page. */
export const askedSchema = z
  .strictObject({
    client: z.string().max(200),
    redirect: z.string().max(200),
    challenge: z.string().regex(/^[\w-]{43}$/),
    state: z.string().max(1000),
  })
  .refine(({ client, redirect }) => clientById(client)?.canReturnTo(redirect))
export type Asked = z.output<typeof askedSchema>

export const connectSchema = z.strictObject({
  asked: askedSchema,
  rights: z.array(z.enum(everyRight)).max(everyRight.length),
  password,
})
export const disconnectSchema = z.strictObject({ id: z.uuid() })
