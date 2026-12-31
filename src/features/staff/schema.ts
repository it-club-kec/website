import { z } from 'zod'
import { everyRight, type Role } from '@/lib/auth/rights'
import { emailField, nameField } from '@/lib/person-fields'

const password = z.string('Write your password.').min(1, 'Write your password.').max(200)
const roles = ['writer', 'lead_writer', 'maintainer', 'admin', 'super_admin'] as const
const role = z.enum(roles, 'Choose a role.')
const userId = z.uuid()

/** What the page showed, so an old page does not give back what was taken away. */
const known = z
  .strictObject({ role: role.nullable(), rights: z.array(z.enum(everyRight)) })
  .optional()

/** Without `rights` the role brings its own. */
const place = {
  role,
  writerFrom: z.enum(['club', 'community'], 'Choose one.').optional(),
  rights: z.array(z.enum(everyRight)).optional(),
}
const knowsWhereFrom = ({ role, writerFrom }: { role: Role; writerFrom?: string }) =>
  role !== 'writer' || Boolean(writerFrom)
const missing = { path: ['writerFrom'], message: 'Choose one.' }

export const accountSchema = z.discriminatedUnion('status', [
  z
    .strictObject({ status: z.literal('active'), userId, ...place, known, password })
    .refine(knowsWhereFrom, missing),
  z.strictObject({ status: z.literal('disabled'), userId, role: role.nullable(), known, password }),
])
export const resetSchema = z.strictObject({ userId, password })
export const inviteSchema = z
  .strictObject({ email: emailField, name: nameField, ...place, password })
  .refine(knowsWhereFrom, missing)
