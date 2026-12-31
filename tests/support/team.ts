import { sql, tag } from './sql'

/** Long ago, so it is never the newest year and the page /team stays as it is. */
export function freeYear() {
  const worker = process.env.TEST_PARALLEL_INDEX
  const taken = sql('select slug from public.club_years').split('\n')
  const two = (year: number) => String(year).padStart(2, '0')
  const free = Array.from({ length: 18 }, (_, n) => `${two(n + 1)}-${two(n + 2)}`).filter(
    // Browser tests that run at once draw from different years.
    (slug, n) => (!worker || n % 4 === Number(worker) % 4) && !taken.includes(slug),
  )
  const slug = free[Math.floor(Math.random() * free.length)]
  if (!slug) throw new Error('Every old year is taken.')
  return slug
}

/** The next run finds what a stopped one left by these names. See `leftovers.ts`. */
export function madeUpTeam() {
  const run = tag()
  const years: string[] = []
  return {
    run,
    title: `shown-${run}`,
    name: (words: string) => `zq${run} ${words}`,
    /** Writes the year down, so it goes away at the end. */
    year(slug = freeYear()) {
      years.push(slug)
      return slug
    },
    remove() {
      sql(`delete from public.people where name like 'zq${run} %'`)
      if (years.length) sql(`delete from public.club_years where slug in ('${years.join("','")}')`)
    },
  }
}
