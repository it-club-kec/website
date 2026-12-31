import {
  checkNames,
  emailProblemOf,
  guessColumns,
  nameProblemOf,
  type Columns as NameColumns,
  type Table,
} from '@/features/certificates/names'
import { oneLine } from '@/lib/plain-text'
import { phoneField } from './schema'

export type Columns = NameColumns & {
  phone: number | null
  class: number | null
  college: number | null
}
export type Row = {
  /** Where it stands in the file, counted from 1. */
  line: number
  name: string
  email: string
  phone: string
  college: string
  class: string
}

const titles = {
  phone: /phone|mobile|whats ?app|contact (no|num)|फोन|मोबाइल/i,
  class: /class|semester|\bsem\b|grade|batch|कक्षा/i,
  college: /college|school|institut|campus|universit|कलेज|विद्यालय/i,
}
/** The first number, because people write two in one cell. A sheet can add ".0" to a number. */
export function phoneOf(cell: string) {
  const parts = cell.replace(/\.0$/, '').split(/[/,;|&]|\bor\b|\band\b/i)
  for (const part of parts) {
    const whole = phoneField.safeParse(part).data
    if (whole) return whole
    const first = part.trim().split(/\s+/)[0] ?? ''
    if (first.replace(/\D/g, '').length >= 9) {
      const alone = phoneField.safeParse(first).data
      if (alone) return alone
    }
  }
  return ''
}
const looksLikePhone = (value: string) => /^\+?\d{9,15}$/.test(phoneOf(value))

export function guessAll(table: Table): Columns {
  const guessed = guessColumns(table)
  const [first = [], ...rest] = table
  const taken = new Set([...guessed.name, guessed.email])
  const find = (test: (column: number) => boolean) => {
    const found = first.findIndex((_, column) => !taken.has(column) && test(column))
    if (found < 0) return null
    taken.add(found)
    return found
  }
  const titled = (words: RegExp) =>
    guessed.hasHeading ? find((column) => words.test(first[column] ?? '')) : null
  const byLook = () =>
    find((column) => {
      const values = (guessed.hasHeading ? rest : table)
        .slice(0, 50)
        .flatMap((row) => row[column] || [])
      return values.length > 0 && values.filter(looksLikePhone).length > values.length / 2
    })
  return {
    ...guessed,
    phone: titled(titles.phone) ?? byLook(),
    class: titled(titles.class),
    college: titled(titles.college),
  }
}

const letters = new Intl.Segmenter()
/** Cuts between characters as people see them. Half an emoji is no text, and the database refuses the whole list. */
export function cut(text: string, most: number) {
  let short = ''
  for (const { segment } of letters.segment(text)) {
    if (short.length + segment.length > most) break
    short += segment
  }
  return short
}

/** One row for each person. The same email twice is one person, and the first row counts. */
export function readRows(table: Table, columns: Columns) {
  const { people, doubles } = checkNames(table, columns, [])
  const emails = new Set<string>()
  let badPhones = 0
  const rows = people.flatMap(({ line, name, email }): Row[] => {
    if (email && emails.has(email)) return []
    emails.add(email)
    const cell = (column: number | null, most: number) =>
      column === null ? '' : cut(oneLine(table[line - 1]?.[column] ?? ''), most)
    const typed = cell(columns.phone, 200)
    const phone = phoneOf(typed)
    if (!phone && /\d/.test(typed)) badPhones += 1
    return [
      {
        line,
        name,
        email,
        phone,
        college: cell(columns.college, 80),
        class: cell(columns.class, 40),
      },
    ]
  })
  return { rows, doubles: doubles + people.length - rows.length, badPhones }
}

export const nameProblem = nameProblemOf
export const emailProblem = (email: string) =>
  email.trim() ? emailProblemOf(email.trim().toLowerCase()) : 'The email is missing.'
export const isWrong = ({ name, email }: Pick<Row, 'name' | 'email'>) =>
  Boolean(nameProblem(name) ?? emailProblem(email))
