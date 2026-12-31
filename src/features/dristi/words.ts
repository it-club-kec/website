export const count = (number: number, one: string, many = `${one}s`) =>
  `${number} ${number === 1 ? one : many}`

const second = 1000
const minute = 60 * second
const hour = 60 * minute
const day = 24 * hour

export function ago(ms: number) {
  if (ms < 5 * second) return 'just now'
  if (ms < minute) return `${Math.floor(ms / second)} seconds ago`
  if (ms < hour) return `${count(Math.floor(ms / minute), 'minute')} ago`
  if (ms < day) return `${count(Math.floor(ms / hour), 'hour')} ago`
  return `${count(Math.floor(ms / day), 'day')} ago`
}

const twoDigits = (number: number) => String(number).padStart(2, '0')

/** 01:24:08, and 30:00:00 for more than a day. */
export function timer(ms: number) {
  const left = Math.max(0, ms)
  return [left / hour, (left % hour) / minute, (left % minute) / second]
    .map((part) => twoDigits(Math.floor(part)))
    .join(':')
}

/** web to Web, reverse-engineering to Reverse engineering. */
export const categoryName = (category: string) =>
  category.charAt(0).toUpperCase() + category.slice(1).replaceAll('-', ' ')

/** Hackathon, CTF and Games. */
export const list = (words: string[]) => new Intl.ListFormat('en-GB').format(words)
