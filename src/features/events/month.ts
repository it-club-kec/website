import { nepalDay } from '@/lib/time'

const name = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const isoDay = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10)
/** '2027-01' gives [2027, 0], because JavaScript counts months from 0. */
const parts = (month: string) => {
  const [year = 0, number = 1] = month.split('-').map(Number)
  return [year, number - 1] as const
}

export const monthName = (month: string) => name.format(new Date(`${month}-01`))

export const moveMonth = (month: string, by: number) => {
  const [year, index] = parts(month)
  return isoDay(year, index + by, 1).slice(0, 7)
}

/** Always six weeks, so the page keeps its height from month to month. */
export function monthDays(month: string) {
  const [year, index] = parts(month)
  const weekday = new Date(Date.UTC(year, index, 1)).getUTCDay()
  return Array.from({ length: 42 }, (_, cell) => isoDay(year, index, cell + 1 - weekday))
}

/** The first one to start comes first. */
export const eventsOn = <T extends { startsAt: string; endsAt: string }>(
  events: T[],
  day: string,
) =>
  events
    .filter(
      ({ startsAt, endsAt }) =>
        nepalDay(Date.parse(startsAt)) <= day && day <= nepalDay(Date.parse(endsAt) - 1),
    )
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
