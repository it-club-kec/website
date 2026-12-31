import { z } from 'zod'
import { manyLines, oneLine } from './plain-text'

// Nobody proves that an email is theirs. A link in the name would let a stranger send
// adverts to anyone, in an email from the club.
const linkLike = /[/\\@<>]|[\p{L}\p{N}-]{2,}[.\u3002]\p{L}{2,}|www[.\u3002]/iu
/** Looks at the plain form, so wide letters, other dots and unseen marks between them hide nothing. */
const looksLikeLink = (name: string) =>
  linkLike.test(name.normalize('NFKC').replace(/\p{Default_Ignorable_Code_Point}/gu, ''))
const hasLetter = /(?!\p{Default_Ignorable_Code_Point})[\p{L}\p{N}]/u

export const nameField = z
  .string('Write your name.')
  .max(400, 'Use at most 80 letters.')
  .transform(oneLine)
  .pipe(
    z
      .string()
      .regex(hasLetter, 'Write your name.')
      .max(80, 'Use at most 80 letters.')
      .refine((name) => !looksLikeLink(name), 'Write only your name. Put a space after each dot.'),
  )

export const emailField = z
  .string('Write your email.')
  .trim()
  .toLowerCase()
  .max(254, 'This email is too long.')
  .pipe(z.email('Write the whole email, like name@example.com.'))

const nepaliDigits = '०१२३४५६७८९'
/** All mobile numbers of Nepal start with 97 or 98. New ranges open inside these, so the third digit stays free. */
export const nepaliMobileField = z
  .string('Write your mobile number.')
  .max(60, 'Write only your mobile number.')
  .transform((typed) =>
    typed
      .replace(/[०-९]/g, (digit) => String(nepaliDigits.indexOf(digit)))
      .replace(/[\s().-]/g, '')
      .replace(/^(?:\+|00)?977(?=\d{10}$)/, ''),
  )
  .pipe(
    z
      .string()
      .min(1, 'Write your mobile number.')
      .regex(/^\d*$/, 'Use a mobile number of Nepal, with digits only.')
      .length(10, 'A mobile number has 10 digits, like 98XXXXXXXX.')
      .regex(/^9[78]/, 'A mobile number of Nepal starts with 97 or 98.'),
  )

export const longTextField = (max: number) =>
  z
    .string()
    .max(max * 2, `Use at most ${max} letters.`)
    .transform(manyLines)
    .pipe(z.string().max(max, `Use at most ${max} letters.`))
