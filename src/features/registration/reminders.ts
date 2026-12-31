// Apart from the schema, because the pages need these words without everything that checks a form.
export const reminders = { '3d': '3 days before', '1d': '1 day before', '3h': '3 hours before' }
export type Reminder = keyof typeof reminders

const hour = 60 * 60 * 1000
const hoursBefore: Record<Reminder, number> = { '3d': 72, '1d': 24, '3h': 3 }
/** Whoever signs up in the last hour before a reminder does not get it, so nobody is asked about it. */
export const remindersLeft = (startsAt: string, now: number) =>
  (Object.keys(reminders) as Reminder[]).filter(
    (reminder) => Date.parse(startsAt) - (hoursBefore[reminder] + 1) * hour > now,
  )
