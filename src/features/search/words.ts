/** The same words typed in another way should find the same cached answer. */
export const cleanWords = (typed: string) =>
  typed
    .normalize('NFC')
    .replace(/[\p{Cc}\s]+/gu, ' ')
    .trim()
    .toLowerCase()
    .slice(0, 80)
    .toWellFormed()
