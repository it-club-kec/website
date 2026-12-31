// Controls and format marks: they split a word or turn it around without being seen. Two stay,
// because Nepali and other scripts, and many emoji, are not written correctly without them. Half of an
// emoji and the last two are no letters at all, and one of them makes a whole XML file unreadable.
const unseen = /(?![\u200c\u200d])[\p{Cc}\p{Cf}\p{Cs}\ufffe\uffff]/gu

/** For names, titles and email headers: whatever was typed becomes one line. */
export const oneLine = (text: string) =>
  text.replace(/\s+/gu, ' ').replace(unseen, '').replace(/ +/g, ' ').trim()

/** For messages: keeps the line breaks and nothing else that cannot be seen. */
export const manyLines = (text: string) =>
  text
    .split(/\r\n|[\n\r\u0085\u2028\u2029]/u)
    .map((line) => line.replace(/\t/g, ' ').replace(unseen, '').trimEnd())
    .join('\n')
    .trim()
