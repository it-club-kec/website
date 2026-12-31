import type { RichText } from '@/lib/blocks'
import { linkShape } from '@/lib/link-shape'

/**
 * People write **bold**, *italic*, `code` and [words](link) in a plain text box, as on Discord.
 * These two functions turn that into the stored text and back, and nothing gets lost on the way.
 */

type Span = RichText[number]
type Look = Omit<Span, 'text'>
type Token =
  | { kind: 'words'; text: string; link?: string }
  | { kind: 'code'; text: string; link?: string }
  | { kind: 'stars'; count: number; opens: boolean; closes: boolean; link?: string }

const sign = /[\\*`[\]]/
const code = /`((?:\\[\\`]|[^`\\]|\\(?![\\`]))+)`/y
const link = /\[((?:\\[\s\S]|`(?:\\[\\`]|[^`\\]|\\(?![\\`]))+`|[^[\]\\`])+)\]\(([^()\s]+)\)/y

function matchAt(shape: RegExp, text: string, at: number) {
  shape.lastIndex = at
  return shape.exec(text)
}

function tokensOf(text: string, inLink?: string): Token[] {
  const tokens: Token[] = []
  for (let at = 0; at < text.length;) {
    const here = text[at]!
    if (here === '\\' && sign.test(text[at + 1] ?? '')) {
      tokens.push({ kind: 'words', text: text[at + 1]!, link: inLink })
      at += 2
      continue
    }
    const codeHere = here === '`' ? matchAt(code, text, at) : null
    if (codeHere) {
      const words = codeHere[1]!.replace(/\\([\\`])/g, '$1')
      tokens.push({ kind: 'code', text: words, link: inLink })
      at += codeHere[0].length
      continue
    }
    const linkHere = here === '[' && !inLink ? matchAt(link, text, at) : null
    if (linkHere && linkHere[2]!.length <= 500 && linkShape.test(linkHere[2]!)) {
      tokens.push(...tokensOf(linkHere[1]!, linkHere[2]))
      at += linkHere[0].length
      continue
    }
    if (here === '*') {
      let end = at
      while (text[end] === '*') end++
      const [before, after] = [text[at - 1], text[end]]
      tokens.push({
        kind: 'stars',
        count: end - at,
        // At the edge of a link's words the neighbor is the link itself, which is not a space.
        opens: after ? /\S/.test(after) : Boolean(inLink),
        closes: before ? /\S/.test(before) : Boolean(inLink),
        link: inLink,
      })
      at = end
      continue
    }
    tokens.push({ kind: 'words', text: here, link: inLink })
    at++
  }
  return tokens
}

const looks = ['bold', 'italic'] as const
const turns = { bold: [2, 3], italic: [1, 3] } as const

export function fromMarks(marked: string): RichText {
  const tokens = tokensOf(marked)
  const now = { bold: false, italic: false }
  const spans = tokens.flatMap((token, index): Span[] => {
    const add = (text: string, more?: Look): Span[] => [
      {
        text,
        ...(now.bold && { bold: true }),
        ...(now.italic && { italic: true }),
        ...more,
        ...(token.link && { link: token.link }),
      },
    ]
    if (token.kind === 'words') return add(token.text)
    if (token.kind === 'code') return add(token.text, { code: true })

    let left = token.count
    for (const look of looks) {
      const counts: readonly number[] = turns[look]
      if (!counts.includes(token.count)) continue
      const closesLater = tokens
        .slice(index + 1)
        .some((next) => next.kind === 'stars' && next.closes && counts.includes(next.count))
      if (now[look] ? !token.closes : !(token.opens && closesLater)) continue
      now[look] = !now[look]
      left -= look === 'bold' ? 2 : 1
    }
    return left > 0 ? add('*'.repeat(left)) : []
  })
  return tidy(spans)
}

const same = (one: Look, two: Look) =>
  one.bold === two.bold &&
  one.italic === two.italic &&
  one.code === two.code &&
  one.link === two.link

/**
 * The same words with fewer pieces. A space at the edge of bold words is not bold, because nobody
 * can see it and the marks could not say it.
 */
export function tidy(text: RichText): RichText {
  const pieces = text.flatMap(({ text: words, ...look }): Span[] => {
    const safe = look.link && {
      link: look.link.replace(/[()]/g, (sign) => (sign === '(' ? '%28' : '%29')),
    }
    return (look.code ? [words] : (words.match(/\s+|\S+/g) ?? [])).map((part) => ({
      text: part,
      ...look,
      ...safe,
    }))
  })
  const isSpace = (piece: Span) => !piece.code && !piece.text.trim()
  const near = (from: number, step: number) => {
    let at = from + step
    while (pieces[at] && isSpace(pieces[at]!)) at += step
    return pieces[at]
  }
  const done: Span[] = []
  pieces.forEach((piece, index) => {
    const next = { ...piece }
    if (isSpace(piece)) {
      const sides = [near(index, -1), near(index, 1)]
      for (const look of looks) {
        if (sides.every((side) => side?.[look])) next[look] = true
        else delete next[look]
      }
    }
    const last = done.at(-1)
    if (last && same(last, next)) last.text += next.text
    else done.push(next)
  })
  return done.some(({ text: words }) => words.trim()) ? done : []
}

function write(spans: RichText, isCareful: boolean) {
  const now = { bold: false, italic: false }
  /** What was turned on inside a link is turned off inside it too, so it reads well. */
  let inLink: { address: string; before: typeof now } | null = null
  let marked = ''
  const turn = (to: Look, only: readonly (typeof looks)[number][] = looks) => {
    let stars = 0
    for (const look of only) {
      if (now[look] === Boolean(to[look])) continue
      now[look] = !now[look]
      stars += look === 'bold' ? 2 : 1
    }
    marked += '*'.repeat(stars)
  }
  const leaveLink = (next: Look) => {
    if (!inLink || inLink.address === next.link) return
    const { address, before } = inLink
    turn(
      next,
      looks.filter((look) => now[look] && !before[look] && !next[look]),
    )
    marked += `](${address})`
    inLink = null
  }
  for (const { text, ...look } of spans) {
    leaveLink(look)
    turn(look)
    if (look.link && !inLink) {
      inLink = { address: look.link, before: { ...now } }
      marked += '['
    }
    if (look.code) marked += `\`${text.replace(/[\\`]/g, '\\$&')}\``
    else marked += isCareful ? text.replace(/[\\*`[\]]/g, '\\$&') : text
  }
  leaveLink({})
  turn({})
  return marked
}

export function toMarks(text: RichText): string {
  const spans = tidy(text)
  const simple = write(spans, false)
  const isSame = JSON.stringify(fromMarks(simple)) === JSON.stringify(spans)
  return isSame ? simple : write(spans, true)
}
