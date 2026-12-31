import { z } from 'zod'
import { newsFields } from '@/features/contacts/schema'
import { emailField, longTextField, nameField, nepaliMobileField } from '@/lib/person-fields'
import { cvMegabytes } from './limits'

export const interests = {
  code: 'Code',
  design: 'Design',
  events: 'Events',
  games: 'Games',
} as const
export type Interest = keyof typeof interests

const interestKeys = Object.keys(interests) as [Interest, ...Interest[]]

export const semesters = ['1', '2', '3', '4', '5', '6', '7', '8'] as const

export const joinSchema = z.strictObject({
  name: nameField,
  email: emailField,
  phone: nepaliMobileField,
  semester: z.enum(semesters, 'Choose your semester.').transform(Number),
  message: longTextField(1000),
  interests: z.array(z.enum(interestKeys, 'Choose from the list.')).max(interestKeys.length),
  cv: z
    .file('Choose a PDF.')
    .min(1, 'This file is empty.')
    .max(cvMegabytes * 1_000_000, `This CV is too large. Use one under ${cvMegabytes} MB.`)
    .optional(),
  ...newsFields,
})

/** `closed` means that joining closed after the page was loaded. Show the closed page. */
export type Asked = { result: 'saved' | 'closed' }

/** On the Join page while joining is closed, when nobody wrote something else in the dashboard. */
export const usualClosedText =
  'We are not taking new members right now. Leave your email and we will tell you when it opens.'

export const waitSchema = z.strictObject({ email: emailField })

/** `open` means that joining opened after the page was loaded. Show the form. */
export type Waiting = { result: 'saved' | 'open' }

export const leaveSchema = z.strictObject({
  id: z.uuid('This link is not complete.'),
  version: z.int('This link is not complete.').min(1, 'This link is not complete.'),
  code: z.string().min(1, 'This link is not complete.').max(100, 'This link is not complete.'),
})
