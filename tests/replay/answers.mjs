const day = 24 * 60 * 60 * 1000
const hour = day / 24

/** Whole days, so 10:00 stays 10:00. The seed counts from the start of an hour, so this does too. */
export const daysSince = (seededAt, now) =>
  Math.floor((now - Math.floor(Date.parse(seededAt) / hour) * hour) / day)

/** Kept as text a person can read, with commas and brackets instead of codes. */
export function readable(url) {
  try {
    return decodeURIComponent(url)
  } catch {
    return url
  }
}

export const nameOf = ({ method, path, body }) => `${method} ${path}${body ? ` ${body}` : ''}`

/** Moves every value that is a day or a moment. Dates inside a sentence stay as they are. */
export function shiftDays(answer, days) {
  const moment = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2}))?$/
  return JSON.parse(JSON.stringify(answer), (_, value) =>
    typeof value === 'string' && moment.test(value)
      ? new Date(Date.parse(value.slice(0, 10)) + days * day).toISOString().slice(0, 10) +
        value.slice(10)
      : value,
  )
}
