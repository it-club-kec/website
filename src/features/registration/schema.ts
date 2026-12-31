import { z } from 'zod'
import { newsFields } from '@/features/contacts/schema'
import type { QrPicture } from '@/lib/qr'
import { emailField, nameField } from '@/lib/person-fields'
import { reminders, type Reminder } from './reminders'

const remindersField = z
  .array(z.enum(Object.keys(reminders) as [Reminder, ...Reminder[]]))
  .max(3)
  .transform((chosen) => [...new Set(chosen)])

export const registerSchema = z.strictObject({
  requestId: z.uuid('Load the page again and try once more.'),
  event: z
    .string()
    .max(80)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'This event does not exist.'),
  name: nameField,
  email: emailField,
  /** Missing when every moment is over. */
  reminders: remindersField.default(['1d']),
  ...newsFields,
})

/** `cancelLink` and `ticket`, the QR code, are only for the person who signed up just now, on this page. */
export type Registered =
  | { result: 'seat'; cancelLink: string; ticket: QrPicture }
  | { result: 'waiting'; place: number; cancelLink: string }
  /** This email has a place already. Say only "check your inbox", never which place. */
  | { result: 'already' }
  | { result: 'full' | 'not_open' | 'closed' }

/** The three values of the private link, see `linkValues` in lib/link-values. */
export const cancelSchema = z.strictObject({
  id: z.uuid('This link is not complete.'),
  version: z.int('This link is not complete.').min(1, 'This link is not complete.'),
  code: z.string().min(1, 'This link is not complete.').max(100, 'This link is not complete.'),
})

export const remindSchema = cancelSchema.extend({ reminders: remindersField })

/** What a private link opens. `ticket` is there for as long as the person has a seat. */
export type Place = {
  event: { slug: string; title: string }
  state: 'seat' | 'waiting' | 'cancelled'
  ticket: QrPicture | null
  isCancelled: boolean
  /** Those that can still come, and which of them this person chose. */
  reminders: { left: Reminder[]; chosen: Reminder[] }
}

/**
 * `already`: this place was given back before, for example by a second press.
 * `started`: too late, the event has begun. Nothing changed.
 */
export type Cancelled = {
  result: 'cancelled' | 'already' | 'started'
  event: { slug: string; title: string }
}
