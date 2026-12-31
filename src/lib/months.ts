import { fromNepalInput, nepal, nepalDay } from './time'

/** '2027-02' for a month or '2027' for the whole year, from an address. */
export const readWhen = (asked: unknown) =>
  typeof asked === 'string' && /^20\d\d(-(0[1-9]|1[0-2]))?$/.test(asked) ? asked : undefined

/** The first day of `when` and the first day after it. */
export function daysOf(when: string): [from: string, until: string] {
  const [year = 0, month] = when.split('-').map(Number)
  if (!month) return [`${year}-01-01`, `${year + 1}-01-01`]
  const next = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`
  return [`${when}-01`, `${next}-01`]
}
/** The same as moments, because a day in Nepal starts earlier than in London. */
export const momentsOf = (when: string) =>
  daysOf(when).map((day) => fromNepalInput(day, '00:00')) as [from: string, until: string]

const name = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: nepal })
/** "February 2027" */
export const monthName = (month: string) => name.format(new Date(`${month}-15T00:00:00Z`))

/** Rows that stand together keep their order: [["February 2027", [...]], ...] */
export function byMonth<Row>(rows: Row[], dayOf: (row: Row) => string) {
  const months = Map.groupBy(rows, (row) => nepalDay(Date.parse(dayOf(row))).slice(0, 7))
  return [...months].map(([month, list]) => ({ month, name: monthName(month), rows: list }))
}

/** The words for a list that is empty only because of the month. */
export const nothingIn = (when: string) => ({
  title: `Nothing in ${when.length === 4 ? when : monthName(when)}`,
  text: 'Choose another month, or “Any time”.',
})
