const second = 1000
const minute = 60 * second
const hour = 60 * minute
const day = 24 * hour

/** Days, hours, minutes and seconds. The last second counts as one, so zero is really zero. */
export function timeLeft(ms: number) {
  const left = Math.max(0, Math.ceil(ms / second) * second)
  return [left / day, (left % day) / hour, (left % hour) / minute, (left % minute) / second].map(
    (part) => String(Math.floor(part)).padStart(2, '0'),
  )
}
