import { z } from 'zod'
import { formatTime, fromNepalInput, nepalDay } from '@/lib/time'

/** What a `datetime-local` field holds, in Nepal time. */
export const inputMoment = (at: string | null) =>
  at ? `${nepalDay(Date.parse(at))}T${formatTime(at)}` : ''

export const momentField = z
  .string('Choose a day and a time.')
  .regex(/^20\d\d-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/, 'Choose a day and a time.')
  .refine((value) => !Number.isNaN(Date.parse(`${value}Z`)), {
    error: 'Choose a day and a time.',
    abort: true,
  })
  .transform((value) => fromNepalInput(value.slice(0, 10), value.slice(11)))
