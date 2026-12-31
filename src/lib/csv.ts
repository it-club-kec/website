/**
 * A file that spreadsheet programs open. What people typed must never run there as a formula, so
 * such a cell gets a ' in front. The mark at the start tells Excel that the letters are UTF-8.
 */
export const toCsv = (rows: (string | number)[][]) =>
  `\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`

function cell(value: string | number) {
  const text = String(value)
  const safe = typeof value === 'string' && /^\s*[=+\-@]/.test(text) ? `'${text}` : text
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}
