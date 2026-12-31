import { z } from 'zod'
import { fromNepalInput } from './time'

/** For a `Field` with `type="datetime-local"`. What it holds is Nepal time. Empty becomes null. */
export const momentField = z
  .string()
  .default('')
  .transform((value, context) => {
    if (!value) return null
    const [, date, time] = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(value) ?? []
    if (date && time && !Number.isNaN(Date.parse(`${value}Z`))) return fromNepalInput(date, time)
    context.addIssue({ code: 'custom', message: 'Choose a date and a time.' })
    return z.NEVER
  })
