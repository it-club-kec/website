const runsAsFormula = /^[=+\-@＝＋－＠]/

/** A `;` or a tab also starts a new cell in some countries, so what follows it could run as a formula. */
function cell(value: string | number) {
  const words = String(value)
    .replace(/[;\t\r\n]+/g, ' ')
    .trim()
  return `"${(runsAsFormula.test(words) ? `'${words}` : words).replaceAll('"', '""')}"`
}

/** For Excel, Google Sheets and LibreOffice. The first sign tells Excel that नाम is not broken. */
export const spreadsheet = (rows: (string | number)[][]) =>
  `\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`
