const two = (year: number) => String(((year % 100) + 100) % 100).padStart(2, '0')
const inNepali = (digits: string) =>
  digits.replace(/\d/g, (digit) => String.fromCharCode(0x966 + Number(digit)))

/** '८३/८४' for '26-27'. The club year starts in summer, and 2026 is then 2083 in the Nepali calendar. */
export const yearName = (slug: string) =>
  slug
    .split('-')
    .map((year) => inNepali(two(Number(year) + 57)))
    .join('/')

/** '2026/27' for '26-27'. */
export const westernYear = (slug: string) => `20${slug.replace('-', '/')}`

const slugOf = (first: number) => `${two(first)}-${two(first + 1)}`

/**
 * The years that can still be added: first the one after the newest, then the older ones, back to twenty years
 * before the oldest. `taken` comes newest first.
 */
export function yearChoices(taken: string[], today = new Date()) {
  const first = (slug: string) => Number(slug.slice(0, 2))
  const running = (today.getFullYear() - (today.getMonth() < 6 ? 1 : 0)) % 100
  const next = taken[0] ? first(taken[0]) + 1 : running
  const oldest = taken.length ? first(taken.at(-1)!) : running
  const last = Math.max(0, oldest - 20)
  return Array.from({ length: next - last + 1 }, (_, back) => slugOf(next - back)).filter(
    (slug) => !taken.includes(slug),
  )
}
