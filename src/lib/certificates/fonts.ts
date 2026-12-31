import 'server-only'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import * as hb from 'harfbuzzjs'
import { type Path, placed, type Step } from './path'

const folder = join(process.cwd(), 'src/lib/certificates/fonts')

/** The four voices of a certificate. Each has Nepali letters of the same weight behind it. */
const faces = {
  title: { file: 'ChakraPetch-Bold.ttf', axes: {}, nepali: 700 },
  strong: { file: 'ChakraPetch-SemiBold.ttf', axes: {}, nepali: 600 },
  text: { file: 'DMSans.ttf', axes: { wght: 400, opsz: 14 }, nepali: 400 },
  code: { file: 'JetBrainsMono.ttf', axes: { wght: 400 }, nepali: 400 },
} as const
export type Voice = keyof typeof faces

type Font = { font: hb.Font; upem: number; glyphs: Map<number, Path> }
/** Nepali letters fill more of the line than Latin ones of the same size. */
const nepaliSize = 0.88
type Glyph = { from: Font; id: number; x: number; y: number }
/** Everything is in parts of the letter size, so one shaped line fits every size. */
export type Shaped = { width: number; glyphs: Glyph[] }
export type Voices = Record<Voice, { font: Font; nepali: Font; ascent: number; descent: number }>

const files = new Map<string, Promise<hb.Face>>()
function face(file: string) {
  const known = files.get(file)
  if (known) return known
  const opened = readFile(join(folder, file)).then((data) => {
    const bytes = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
    return new hb.Face(new hb.Blob(bytes as ArrayBuffer), 0)
  })
  files.set(file, opened)
  opened.catch(() => files.delete(file))
  return opened
}

async function open(file: string, axes: Record<string, number>, share = 1): Promise<Font> {
  const from = await face(file)
  const font = new hb.Font(from)
  const variations = Object.entries(axes).map(([tag, value]) => new hb.Variation(tag, value))
  if (variations.length) font.setVariations(variations)
  return { font, upem: from.upem / share, glyphs: new Map() }
}

let ready: Promise<Voices> | undefined
/** Opened once and kept for as long as the server runs. */
export function voices() {
  ready ??= Promise.all(
    Object.entries(faces).map(async ([voice, { file, axes, nepali }]) => {
      const font = await open(file, axes)
      const { ascender, descender } = font.font.hExtents()
      return [
        voice,
        {
          font,
          nepali: await open('AnekDevanagari.ttf', { wght: nepali, wdth: 100 }, nepaliSize),
          ascent: ascender / font.upem,
          descent: -descender / font.upem,
        },
      ] as const
    }),
  ).then((all) => Object.fromEntries(all) as Voices)
  ready.catch(() => (ready = undefined))
  return ready
}

/** They change how their neighbours look and have no picture of their own. */
const unseen = /[\p{Default_Ignorable_Code_Point}\s]/u
const has = ({ font }: Font, letter: string) =>
  [...letter].every((sign) => unseen.test(sign) || font.nominalGlyph(sign.codePointAt(0) ?? 0))

const letters = new Intl.Segmenter('ne', { granularity: 'grapheme' })

/** The letters that no font of ours can print, such as emoji and Chinese. */
export function unprintable(text: string, { text: { font, nepali }, title }: Voices) {
  const all = [...letters.segment(text)].map(({ segment }) => segment)
  return [
    ...new Set(all.filter((one) => !has(nepali, one) && !(has(font, one) && has(title.font, one)))),
  ]
}

/** HarfBuzz joins Nepali letters and moves vowel signs, the same way browsers and Android do. */
export function shape(text: string, { font, nepali }: Voices[Voice]): Shaped {
  const runs: { from: Font; words: string }[] = []
  for (const { segment } of letters.segment(text)) {
    const last = runs.at(-1)
    const from = last && unseen.test(segment) ? last.from : has(font, segment) ? font : nepali
    if (last?.from === from) last.words += segment
    else runs.push({ from, words: segment })
  }
  const glyphs: Glyph[] = []
  let width = 0
  for (const { from, words } of runs) {
    const buffer = new hb.Buffer()
    buffer.addText(words)
    buffer.guessSegmentProperties()
    hb.shape(from.font, buffer)
    const positions = buffer.getGlyphPositions()
    for (const [at, { codepoint }] of buffer.getGlyphInfos().entries()) {
      const { xAdvance = 0, xOffset = 0, yOffset = 0 } = positions[at] ?? {}
      glyphs.push({ from, id: codepoint, x: width + xOffset / from.upem, y: -yOffset / from.upem })
      width += xAdvance / from.upem
    }
  }
  return { width, glyphs }
}

function outline({ font, upem, glyphs }: Font, id: number) {
  const known = glyphs.get(id)
  if (known) return known
  const drawn = font
    .glyphToJson(id)
    .map(
      ({ type, values }) =>
        [type, ...values.map((value, at) => (at % 2 ? -value : value) / upem)] as Step,
    )
  glyphs.set(id, drawn)
  return drawn
}

/** The letters as shapes, starting at `x` with their feet on `y`. */
export const outlines = ({ glyphs }: Shaped, x: number, y: number, size: number): Path =>
  glyphs.flatMap((glyph) =>
    placed(outline(glyph.from, glyph.id), x + glyph.x * size, y + glyph.y * size, size),
  )
