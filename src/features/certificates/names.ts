import { emailField, nameField } from '@/lib/person-fields'
import { oneLine } from '@/lib/plain-text'

export type Table = string[][]
/** Which column holds what, counted from 0. A name can be in two of them, first name and last name. */
export type Columns = { hasHeading: boolean; name: number[]; email: number | null }
export type Listed = {
  /** Where it stands in the file, counted from 1. */
  line: number
  name: string
  email: string
  nameProblem?: string
  emailProblem?: string
  /** Worth a look, but it may be right. */
  note?: string
}

export const mostNames = 1000

const starts = (bytes: Uint8Array, ...signs: number[]) =>
  signs.every((sign, at) => bytes[at] === sign)

/** Turns a file into words, or says in one sentence what to do instead. */
export function readFile(bytes: Uint8Array): { text: string } | { problem: string } {
  if (starts(bytes, 0x50, 0x4b) || starts(bytes, 0xd0, 0xcf)) {
    return {
      problem:
        'This is an Excel file. Open it, choose File, Save as, then "CSV UTF-8", and choose the new file here.',
    }
  }
  if (starts(bytes, 0xff, 0xfe)) return { text: new TextDecoder('utf-16le').decode(bytes) }
  if (starts(bytes, 0xfe, 0xff)) return { text: new TextDecoder('utf-16be').decode(bytes) }
  if (bytes.includes(0)) return { problem: 'We cannot read this file. Choose a CSV file.' }
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
  } catch {
    return { text: new TextDecoder('windows-1252').decode(bytes) }
  }
}

/** `null` when a quote is opened and never closed. */
function split(text: string, sign: string, withQuotes: boolean): Table | null {
  const rows: Table = [[]]
  let cell = ''
  let quoted = false
  const endCell = () => {
    rows.at(-1)?.push(cell)
    cell = ''
  }
  for (let at = 0; at < text.length; at++) {
    const letter = text.charAt(at)
    if (quoted) {
      if (letter !== '"') cell += letter
      else if (text[at + 1] === '"') cell += text.charAt(++at)
      else quoted = false
    } else if (withQuotes && letter === '"' && !cell.trim()) {
      cell = ''
      quoted = true
    } else if (letter === sign) endCell()
    else if (letter === '\n') {
      endCell()
      rows.push([])
    } else cell += letter
  }
  endCell()
  return quoted ? null : rows
}

/** Cells from a CSV file or from a copied part of a sheet. */
export function readTable(raw: string): Table {
  let text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const named = /^sep=(.)\n/i.exec(text)
  if (named) text = text.slice(named[0].length)
  const read = (sign: string) => split(text, sign, true) ?? split(text, sign, false) ?? []
  // The right sign gives the most lines with the same number of cells, and more than one.
  const score = (rows: Table) => {
    const widths = rows.slice(0, 50).map((row) => row.length)
    const usual = Math.max(...widths)
    return usual < 2 ? 0 : widths.filter((width) => width === usual).length
  }
  const [rows = []] = (named?.[1] ? [named[1]] : ['\t', ';', ','])
    .map(read)
    .sort((a, b) => score(b) - score(a))
  const full = rows
    .map((row) => row.map((value) => value.trim()))
    .filter((row) => row.some((value) => value))
  const width = Math.max(0, ...full.map((row) => row.length))
  return full.map((row) => [...row, ...Array<string>(width - row.length).fill('')])
}

const isEmail = (value: string) => emailField.safeParse(value).success
const looksLikeName = (value: string) =>
  /^[\p{L}\p{M}\p{Zs}.'’\u200c\u200d-]+$/u.test(value) && nameField.safeParse(value).success

const headings = {
  first: /^(first|given|पहिलो)\b.*|^first ?name/i,
  last: /^(last|sur|family)[ _-]?name|^थर/i,
  name: /name|नाम|participant|student/i,
  notName: /college|school|event|team|father|mother|user|file|company|parent|organi[sz]ation|कलेज/i,
  email: /e-?mail|^mail|इमेल|ईमेल/i,
}

export function guessColumns(table: Table): Columns {
  const [first = [], ...rest] = table
  const isHeading =
    !first.some(isEmail) &&
    first.some((cell) =>
      [headings.name, headings.email, headings.first].some((words) => words.test(cell)),
    )
  const rows = (isHeading ? rest : table).slice(0, 50)
  const share = (column: number, test: (value: string) => boolean) => {
    const values = rows.map((row) => row[column] ?? '').filter(Boolean)
    return values.length ? values.filter(test).length / values.length : 0
  }
  const columns = first.map((_, column) => column)
  const best = (points: (column: number) => number, least: number) => {
    const [found] = columns
      .map((column) => ({ column, points: points(column) }))
      .sort((a, b) => b.points - a.points)
    return found && found.points >= least ? found.column : null
  }
  const titled = (words: RegExp) => (column: number) => isHeading && words.test(first[column] ?? '')

  const email = best(
    (column) => share(column, isEmail) + (titled(headings.email)(column) ? 0.6 : 0),
    0.5,
  )
  const [firstName, lastName] = [headings.first, headings.last].map((words) =>
    columns.find(titled(words)),
  )
  if (firstName !== undefined && lastName !== undefined) {
    return { hasHeading: isHeading, name: [firstName, lastName], email }
  }
  const name = best((column) => {
    if (column === email) return 0
    const isOther = titled(headings.notName)(column)
    const isTitled = titled(headings.name)(column) && !isOther
    // More different values: names rarely repeat, the names of a college or a class do.
    const values = rows.map((row) => row[column] ?? '').filter(Boolean)
    const different = values.length ? new Set(values).size / values.length : 0
    return (
      share(column, looksLikeName) * (0.5 + different / 2) +
      (isTitled ? 1 : 0) -
      (isOther ? 0.5 : 0)
    )
  }, 0.3)
  return { hasHeading: isHeading, name: name === null ? [] : [name], email }
}

const nameWords: Record<string, string> = {
  'Write your name.': 'The name is missing.',
  'Write only your name. Put a space after each dot.':
    'This looks like a link and not like a name.',
}

export function nameProblemOf(name: string) {
  const { success, error } = nameField.safeParse(name)
  const message = error?.issues[0]?.message ?? ''
  return success ? undefined : (nameWords[message] ?? message)
}
export const emailProblemOf = (email: string) =>
  !email || isEmail(email) ? undefined : 'This is not a whole email address.'

const same = (name: string, email: string) => `${email}\n${name.toLocaleLowerCase('en')}`

/**
 * Everybody in the list, with what is wrong with their line. Somebody without an email stays:
 * their certificate can be downloaded and handed over.
 */
export function checkNames(
  table: Table,
  { hasHeading, name: nameColumns, email: emailColumn }: Columns,
  there: { name: string; email: string | null }[],
) {
  const inGroup = new Set(there.map(({ name, email }) => same(name, email ?? '')))
  const seen = new Set<string>()
  const owners = new Map<string, string>()
  const people: Listed[] = []
  let doubles = 0
  let already = 0
  for (const [at, row] of table.entries()) {
    if (hasHeading && at === 0) continue
    const name = oneLine(nameColumns.map((column) => row[column] ?? '').join(' '))
    const email = emailColumn === null ? '' : (row[emailColumn] ?? '').trim().toLowerCase()
    if (!name && !email) continue
    const key = same(name, email)
    if (email && inGroup.has(key)) {
      already += 1
      continue
    }
    if (email && seen.has(key)) {
      doubles += 1
      continue
    }
    const seenBefore = seen.has(key)
    seen.add(key)
    const owner = email && owners.get(email)
    const nameProblem = nameProblemOf(name)
    const emailProblem = emailProblemOf(email)
    const isTwice = !email && (inGroup.has(key) || seenBefore)
    const note = owner
      ? `${owner} has the same email.`
      : isTwice
        ? 'This name is here twice. Without an email we cannot tell if it is one person.'
        : undefined
    if (email && !owner) owners.set(email, name)
    people.push({
      line: at + 1,
      name,
      email,
      ...(nameProblem && { nameProblem }),
      ...(emailProblem && { emailProblem }),
      ...(note && { note }),
    })
  }
  return { people, doubles, already }
}
