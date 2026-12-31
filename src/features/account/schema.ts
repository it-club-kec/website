import { z } from 'zod'
import { emailField, nameField } from '@/lib/person-fields'

export const password = z.string('Write your password.').min(1, 'Write your password.').max(200)
const newPassword = z
  .string('Write a password.')
  .min(12, 'Use at least 12 characters.')
  // The login server counts bytes, and some letters need more than one.
  .refine((words) => new TextEncoder().encode(words).length <= 72, 'This password is too long.')
const appCode = z
  .string('Write the code.')
  .transform((code) => code.replace(/\s/g, ''))
  .pipe(z.string().regex(/^\d{6}$/, 'Write the 6 numbers from the app.'))
const token = z.string().regex(/^[\w-]{16,200}$/, 'This link is not complete.')
/** Only a wish. One that makes no sense must not stop anybody from logging in. */
const next = z.string().max(2000).optional().catch(undefined)

export const logInSchema = z.strictObject({ email: emailField, password, stay: z.boolean(), next })

export const askSchema = z.strictObject({
  name: nameField,
  email: emailField,
  askedFor: z.enum(['writer', 'maintainer'], 'Choose one.'),
  password: newPassword,
})

export const resetSchema = z.strictObject({ email: emailField })

export const emailLinkSchema = z.strictObject({
  type: z.enum(['recovery', 'invite', 'email_change'], 'This link is not complete.'),
  token,
})
export const confirmSchema = z.strictObject({ token, password: newPassword })

export const newPasswordSchema = z.strictObject({
  password: newPassword,
  code: appCode.optional(),
})

export const codeSchema = z.strictObject({ code: appCode, next })
export const logOutSchema = z.strictObject({ everywhere: z.boolean() })
export const startSchema = z.strictObject({ password })

export const nameSchema = z.strictObject({ name: nameField })
export const changePasswordSchema = z
  .strictObject({
    current: password,
    password: newPassword,
    again: z.string(),
    code: appCode.optional(),
  })
  .refine((typed) => typed.again === typed.password, {
    path: ['again'],
    message: 'This is not the same password.',
  })
