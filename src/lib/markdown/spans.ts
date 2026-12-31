import type { RichText } from '@/lib/blocks'

export type Span = RichText[number]
export const looks = ['bold', 'italic', 'code', 'link'] as const

export const sameLook = (one: Span, two: Span) => looks.every((look) => one[look] === two[look])

const isSpace = (piece: Span) => !piece.code && !piece.text.trim()

// Splitting, because a pattern for spaces around a new line is slow on a long row of spaces.
const linesOf = (text: string) => text.split(/\r\n?|\n/).map((line) => line.trim())

/** No spaces around a new line and at the ends, and at most one empty line. The page does not show more. */
export const tidyLines = (text: string) =>
  linesOf(text)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
export const oneLine = (text: string) => linesOf(text).filter(Boolean).join(' ')
/** A new line in the middle is a space, and spaces at the ends stay. */
export const softLines = (text: string) => {
  const lines = text.split(/\r\n?|\n/)
  const last = lines.length - 1
  return lines
    .map((line, at) => (at > 0 ? line.trimStart() : line))
    .map((line, at) => (at < last ? line.trimEnd() : line))
    .join(' ')
}

/** The same words in the fewest pieces. A space at the edge of bold words or a link is only a space. */
export function tidySpans(text: RichText): RichText {
  const pieces: Span[] = []
  for (const { text: words, ...look } of text) {
    const parts = look.code
      ? [softLines(words)]
      : (words.replace(/\r\n?/g, '\n').match(/\s+|\S+/g) ?? [])
    for (const part of parts) {
      const [last, next] = [pieces.at(-1), { text: part, ...look }]
      if (last && isSpace(last) && isSpace(next)) last.text += part
      else pieces.push(next)
    }
  }
  const before: (Span | undefined)[] = []
  const after: (Span | undefined)[] = []
  for (let at = 0, last: Span | undefined; at < pieces.length; at++) {
    before[at] = last
    if (!isSpace(pieces[at]!)) last = pieces[at]
  }
  for (let at = pieces.length - 1, next: Span | undefined; at >= 0; at--) {
    after[at] = next
    if (!isSpace(pieces[at]!)) next = pieces[at]
  }
  const done: Span[] = []
  pieces.forEach((piece, at) => {
    const next: Span = { text: piece.text }
    const [left, right] = isSpace(piece) ? [before[at], after[at]] : [piece, piece]
    if (left?.bold && right?.bold) next.bold = true
    if (left?.italic && right?.italic) next.italic = true
    if (piece.code) next.code = true
    if (left?.link && left.link === right?.link) next.link = left.link
    if (isSpace(piece)) next.text = tidySpace(next.text, !left || !right)
    const last = done.at(-1)
    if (!next.text) return
    if (last && sameLook(last, next)) last.text += next.text
    else done.push(next)
  })
  return done
}

function tidySpace(space: string, isAtEnd: boolean) {
  if (isAtEnd) return ''
  const lines = space.split('\n').length - 1
  return lines ? '\n'.repeat(Math.min(2, lines)) : space
}

export const plainText = (text: RichText) => text.map(({ text: words }) => words).join('')
