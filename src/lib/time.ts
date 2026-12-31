/** Everything on the site happens in Nepal, wherever the visitor or the server is. */
export const nepal = 'Asia/Kathmandu'

const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: nepal, ...options })

const day = format({ day: 'numeric', month: 'long', year: 'numeric' })
const shortDay = format({ day: 'numeric', month: 'long' })
const month = format({ month: 'short' })
const dayNumber = format({ day: '2-digit' })
const clock = format({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

export const formatDay = (at: string) => day.format(new Date(at))
/** Without the year, for something near. */
export const formatShortDay = (at: string) => shortDay.format(new Date(at))
export const formatTime = (at: string) => clock.format(new Date(at))
export const formatMoment = (at: string) => `${formatShortDay(at)}, ${formatTime(at)}`
export const dateTile = (at: string) => ({
  day: dayNumber.format(new Date(at)),
  month: month.format(new Date(at)).toUpperCase().slice(0, 3),
})

export function formatTimes(startsAt: string, endsAt: string) {
  if (formatDay(startsAt) === formatDay(endsAt)) {
    return `${formatTime(startsAt)} to ${formatTime(endsAt)}`
  }
  return `${formatMoment(startsAt)} to ${formatMoment(endsAt)}`
}

/** Day and time together, with both years when it goes on for days. */
export const formatWhen = (startsAt: string, endsAt: string) =>
  formatDay(startsAt) === formatDay(endsAt)
    ? `${formatDay(startsAt)}, ${formatTimes(startsAt, endsAt)}`
    : `${formatDay(startsAt)}, ${formatTime(startsAt)} to ${formatDay(endsAt)}, ${formatTime(endsAt)}`

/** Nepal never changes its clock, so the offset is always the same. */
export const fromNepalInput = (date: string, time: string) =>
  new Date(`${date}T${time}:00+05:45`).toISOString()

const inNepal = (at: number) => new Date(at + (5 * 60 + 45) * 60_000).toISOString()

/** The date in Nepal at this moment, like '2027-02-14'. */
export const nepalDay = (at: number) => inNepal(at).slice(0, 10)

/** With the offset of Nepal, so a machine reads the same hour as a person: '2027-02-14T10:00:00+05:45'. */
export const nepalTime = (at: string) => `${inNepal(Date.parse(at)).slice(0, 19)}+05:45`

/** For a field with a date and a time, like '2027-02-14T10:30'. Without a moment it is ''. */
export const toNepalInput = (at: string | null) => (at ? inNepal(Date.parse(at)).slice(0, 16) : '')

const relative = new Intl.RelativeTimeFormat('en-GB', { numeric: 'auto' })

/** 'Just now', '4 minutes ago', 'Yesterday', '3 days ago'. After a week it is the date. */
export function formatAgo(at: string, now: number) {
  const then = Date.parse(at)
  const minutes = Math.floor((now - then) / 60_000)
  const days = (Date.parse(nepalDay(now)) - Date.parse(nepalDay(then))) / 86_400_000
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return relative.format(-minutes, 'minute')
  if (days < 1) return relative.format(-Math.floor(minutes / 60), 'hour')
  if (days < 7) return days === 1 ? 'Yesterday' : relative.format(-days, 'day')
  return formatDay(at)
}

/** The same after other words: 'Asha, yesterday'. */
export const formatAgoInside = (at: string, now: number) =>
  formatAgo(at, now).replace(/^[A-Z]/, (letter) => letter.toLowerCase())

/** 'in 40 minutes', 'in 5 hours', 'tomorrow', 'in 3 days' */
export function formatIn(at: string, now: number) {
  const then = Date.parse(at)
  const minutes = Math.max(1, Math.round((then - now) / 60_000))
  const days = (Date.parse(nepalDay(then)) - Date.parse(nepalDay(now))) / 86_400_000
  if (minutes < 60) return relative.format(minutes, 'minute')
  if (days < 1) return relative.format(Math.floor(minutes / 60), 'hour')
  return relative.format(days, 'day')
}

/** '1 person', '3 people' */
export const amount = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`
