import 'server-only'
import { checkLink, isPublic } from '@/lib/links'
import { siteUrl } from '@/lib/public-env'
import { formatDay } from '@/lib/time'
import { paint } from './colors'
import { type Design, type DesignKey, designs, page, type Shape } from './designs'
import { mark } from './mark'
import { outlines, shape, type Shaped, type Voice, voices, type Voices } from './fonts'
import { box, type Path, placed, polygon, readPath, type Step } from './path'
import { wordmark } from './wordmark'

export type Signer = { name: string; title: string }
export type Certificate = {
  id: string
  person: string
  event: string
  /** A day, like '2027-02-14'. */
  date: string
  /** The first day, when it lasted longer than one. */
  from?: string | null
  length: string
  sentence: string
  design: DesignKey
  signers: Signer[]
  /** For a test: "SAMPLE" across the paper, and a drawn wave where a signature will stand. */
  sample?: boolean
}

/** One line of words: its letters as shapes, and what a screen reader or a search finds there. */
export type Line = {
  words: string
  path: Path
  fill: string
  x: number
  y: number
  size: number
  width: number
}
export type Area = { x: number; y: number; width: number; height: number }
export type Drawing = {
  title: string
  shapes: Shape[]
  lines: Line[]
  /** Above each signature line. A signature may stand here and nowhere else. */
  places: Area[]
  /** On top of everything else. */
  over: Shape[]
  /** Light on a dark paper. A signature is turned to it. */
  pen: string
  /** Leads to the public check of this one certificate. */
  link: { line: number; area: Area; href: string }
}

/** The letters of a real ID never include 0, so no check can ever find this one. */
export const sampleId = (prefix: string) => `${prefix}-0000-00`

const { ink: dark, volt, ember } = paint
const words = (text: string) => text.trim().split(/\s+/)
const splitter = new Intl.Segmenter('ne', { granularity: 'grapheme' })

/** Breaks between words, and inside a word only when it is wider than the line. */
function wrap(text: string, room: number, measure: (text: string) => number) {
  const lines: string[] = []
  let line = ''
  const add = (piece: string, gap: string) => {
    if (line && measure(line + gap + piece) > room) {
      lines.push(line)
      line = piece
    } else line += (line && gap) + piece
  }
  for (const word of words(text)) {
    if (measure(word) <= room) add(word, ' ')
    else
      for (const [at, { segment }] of [...splitter.segment(word)].entries())
        add(segment, at ? '' : ' ')
  }
  return line ? [...lines, line] : lines
}

type Fit = { size: number; smallest: number; most: number }

/** Smaller letters first, a second line after that, and then as small as it has to be. */
function fit(text: string, width: number, { size, smallest, most }: Fit, voice: Voices[Voice]) {
  const known = new Map<string, number>()
  const measure = (part: string) => {
    const found = known.get(part) ?? shape(part, voice).width
    known.set(part, found)
    return found
  }
  for (let count = 1; ; count = Math.min(count + 1, most)) {
    const least = count === most ? 1 : smallest
    for (let now = size; now >= least; now *= 0.97) {
      const lines = wrap(text, width / now, measure)
      if (lines.length <= count) return { size: now, lines }
    }
    if (count === most) return { size: 1, lines: [text] }
  }
}

export async function drawCertificate(content: Certificate): Promise<Drawing> {
  const design: Design = designs[content.design]
  const { ink = dark, accent = ink } = design
  const all = await voices()
  const lines: Line[] = []
  const unheard: Shape[] = []

  const write = (
    text: string,
    voice: Voice,
    {
      x,
      y,
      width,
      size,
      height,
      fill = ink,
      centered = false,
      right = false,
      unread = false,
    }: {
      x: number
      y: number
      width: number
      size: number
      height: number
      fill?: string
      centered?: boolean
      right?: boolean
      unread?: boolean
    },
  ) => {
    const { ascent, descent } = all[voice]
    const shaped: Shaped = shape(text, all[voice])
    const wide = shaped.width * size
    const left = x + (centered ? (width - wide) / 2 : right ? width - wide : 0)
    const feet = y + (height - (ascent + descent) * size) / 2 + ascent * size
    const path = outlines(shaped, left, feet, size)
    if (unread) {
      unheard.push({ path, fill })
      return wide
    }
    lines.push({
      words: text,
      path,
      fill,
      x: left,
      y: feet,
      size,
      width: wide,
    })
    return wide
  }

  const { x, width, centered, parts } = design.text
  const dayOf = (date: string) => formatDay(`${date}T12:00:00Z`)
  const { from, date } = content
  const day = from && from !== date ? `${dayOf(from)} to ${dayOf(date)}` : dayOf(date)
  const bottom = design.text.end ?? design.signatures.y - 50

  for (const { words: said, voice, at, size, fill, align, atBottom, unread } of design.written ??
    []) {
    const [left, top, room, tall] = at
    const text =
      typeof said === 'string'
        ? said
        : said({ event: content.event, day, length: content.length, id: content.id })
    if (!text) continue
    let most = size
    let found = fit(text, room, { size, smallest: size, most: 99 }, all[voice])
    while (found.lines.length > 1 && found.lines.length * found.size * 1.25 > tall && most > 6) {
      most *= 0.95
      found = fit(text, room, { size: most, smallest: most, most: 99 }, all[voice])
    }
    const single = found.lines.length === 1
    const height = single && !atBottom ? Math.min(tall, size * 1.4) : found.size * 1.25
    const start = atBottom
      ? top + tall - found.lines.length * height
      : top + (align === 'center' && single ? (tall - height) / 2 : 0)
    for (const [down, one] of found.lines.entries()) {
      write(one, voice, {
        x: left,
        y: start + down * height,
        width: room,
        size: found.size,
        height,
        fill,
        centered: align === 'center',
        right: align === 'right',
        unread,
      })
    }
  }
  const beside = lines.length

  /** Draws the column with everything below the name `scale` times as large, and tells where it ends. */
  const column = (scale: number) => {
    lines.length = beside
    const rules: Shape[] = []
    let y = design.text.y
    const block = (
      text: string,
      voice: Voice,
      { size, smallest, most }: Fit,
      line: number,
      room = width,
      fill = ink,
      left = x,
    ) => {
      const found = fit(text, room, { size, smallest, most }, all[voice])
      const height = found.lines.length === 1 ? line : (line / size) * found.size
      return found.lines.map((one) => {
        const wide = write(one, voice, {
          x: left,
          y,
          width,
          size: found.size,
          height,
          fill,
          centered,
        })
        y += height
        return wide
      })
    }
    for (const item of parts) {
      if (item.part === 'gap') y += item.height * scale
      else if (item.part === 'heading') {
        block(
          item.words ?? design.heading,
          'title',
          { size: item.size, smallest: 1, most: 1 },
          item.line,
        )
      } else if (item.part === 'presented') {
        const said = item.words ?? 'Presented to'
        block(said, 'text', { size: 13, smallest: 1, most: 1 }, 18, width, design.soft)
      } else if (item.part === 'command') {
        block(item.words, 'code', { size: 13, smallest: 1, most: 1 }, 19, width, volt)
      } else if (item.part === 'line') {
        const from = x + (width - item.width) / 2
        const ends = [from, from + item.width].map((end) =>
          polygon([end - 6, y + 6], [end, y], [end + 6, y + 6], [end, y + 12]),
        )
        rules.push({ path: [...box(from, y + 5, item.width, 2), ...ends.flat()], fill: volt })
        y += 12
      } else if (item.part === 'name') {
        const size = { size: item.size, smallest: item.size * 0.55, most: 2 }
        if (item.marker) {
          const top = y
          y += 4
          const wide = block(content.person, 'title', size, item.line, width - 32, ink, x + 16)
          y += 6
          rules.push({ path: box(x, top, Math.max(...wide) + 32, y - top), fill: volt })
        } else block(content.person, 'title', size, item.line, width, accent)
      } else if (item.part === 'event') {
        const size = item.size * scale
        block(content.event, 'strong', { size, smallest: size * 0.75, most: 2 }, item.line * scale)
      } else if (item.part === 'sentence') {
        const size = (item.size ?? 14) * scale
        if (content.sentence) {
          block(
            content.sentence,
            'text',
            { size, smallest: size, most: 99 },
            (item.line ?? 21) * scale,
            item.width,
          )
        }
      } else if (item.part === 'date') {
        block(day, 'strong', { size: 14, smallest: 1, most: 1 }, 20, width, accent)
      } else if (item.part === 'rule') {
        rules.push({ path: box(x, y, width, 4), fill: volt })
        y += 4
      } else {
        const values = { Event: content.event, Date: day, Length: content.length }
        const shown = design.facts.filter((fact) => values[fact])
        let left = x
        let tall = 36
        for (const [at, fact] of shown.entries()) {
          // The last ones are short. A long name of an event gets what they leave free.
          const room = x + design.signatures.width - left - (shown.length - 1 - at) * 130
          const { size, lines: rows } = fit(
            values[fact],
            room,
            { size: 14, smallest: 9, most: 2 },
            all.strong,
          )
          const label = write(design.labels?.[fact as 'Event'] ?? fact, 'text', {
            x: left,
            y,
            width: room,
            size: 11,
            height: 15,
            fill: design.soft,
          })
          const height = rows.length === 1 ? 19 : size * 1.3
          const wide = rows.map((row, down) =>
            write(row, 'strong', { x: left, y: y + 17 + down * height, width: room, size, height }),
          )
          tall = Math.max(tall, 17 + rows.length * height)
          left += Math.max(label, ...wide, 84) + 36
        }
        y += tall
      }
    }
    return { end: y, rules }
  }
  let scale = 1
  let drawn = column(scale)
  while (drawn.end > bottom && scale > 0.4) drawn = column((scale *= 0.95))

  const signed = design.signatures
  const room = (signed.width - 2 * signed.gap) / 3
  const start = centered
    ? signed.x + ((3 - content.signers.length) * (room + signed.gap)) / 2
    : signed.x
  const places: Area[] = []
  const borders: Path = []
  for (const [at, { name, title }] of content.signers.entries()) {
    const left = start + at * (room + signed.gap)
    borders.push(...box(left, signed.y, room, 1))
    places.push({
      x: left + (centered ? (room - 132) / 2 : 4),
      y: signed.y - 44,
      width: 132,
      height: 42,
    })
    const one = { x: left, width: room, centered }
    const small = (text: string, voice: Voice, size: number) =>
      fit(text, room, { size, smallest: 1, most: 1 }, all[voice]).size
    write(name, 'strong', { ...one, y: signed.y + 9, size: small(name, 'strong', 12), height: 16 })
    write(title, 'text', {
      ...one,
      y: signed.y + 26,
      size: small(title, 'text', 10),
      height: 14,
      fill: design.soft,
    })
  }

  const check = isPublic(siteUrl)
    ? `Check it at ${new URL(siteUrl).host}/certificates`
    : 'Check it on the website of the club'
  const both = shape(content.id, all.code).width * 10 + 12 + shape(check, all.text).width * 10
  const left = centered ? (page.width - both) / 2 : signed.x
  const foot = { y: design.check, width: 0, size: 10, height: 14, fill: design.soft }
  const idWidth = write(content.id, 'code', { ...foot, x: left })
  write(check, 'text', { ...foot, x: left + idWidth + 12 })
  const link = {
    line: lines.length - 1,
    area: { x: left, y: design.check - 4, width: both, height: 22 },
    href: checkLink(content.id),
  }

  const waves = places.map(({ x: left, y }): Shape => {
    const wave = Array.from({ length: 6 }, (_, at): Step[] => [
      ['Q', left + 15 + 18 * at, y + (at % 2 ? 44 : 12), left + 24 + 18 * at, y + 28],
    ]).flat()
    return { path: [['M', left + 6, y + 28], ...wave], line: { color: design.soft, width: 1 } }
  })
  const across = shape('SAMPLE', all.title)
  const size = 190
  const stamp = placed(
    outlines(across, (-across.width * size) / 2, size * 0.35, size),
    page.width / 2,
    page.height / 2,
    1,
    -28,
  )

  const { logo } = design
  const scaled = logo.width / 240
  const logoPart = (path: Path) => placed(path, logo.x, logo.y, scaled)
  return {
    title: `${design.heading}, ${content.person}`,
    shapes: [
      ...design.art,
      { path: logoPart(mark), fill: logo.mark ?? ink },
      { path: logoPart(readPath(wordmark)), fill: logo.words ?? ink },
      ...unheard,
      ...drawn.rules,
      { path: borders, fill: ink },
      ...(content.sample ? waves : []),
    ],
    lines,
    places,
    over: content.sample ? [{ path: stamp, fill: ember, opacity: 0.16 }] : [],
    link,
    pen: ink,
  }
}
