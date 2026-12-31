import 'server-only'
import { deflateSync } from 'node:zlib'
import { paint, rgb } from './colors'
import { page, type Shape } from './designs'
import type { Area, Drawing, Line } from './draw'
import { type Path, round } from './path'

/** Red, green and blue for every dot, row by row. */
export type FlatPicture = { area: Area; width: number; height: number; dots: Buffer }

function steps(path: Path) {
  let [x, y] = [0, 0]
  return path
    .map(([kind, ...v]) => {
      if (kind === 'Z') return 'h'
      const [endX = 0, endY = 0] = v.slice(-2)
      // A PDF knows only curves with two handles.
      const values =
        kind === 'Q'
          ? [x, y, endX, endY].map((from, at) => from + ((v[at % 2] ?? 0) - from) * (2 / 3))
          : v.slice(0, -2)
      ;[x, y] = [endX, endY]
      return `${[...values, endX, endY].map(round).join(' ')} ${{ M: 'm', L: 'l', C: 'c', Q: 'c' }[kind]}`
    })
    .join('\n')
}

const color = (value: string) =>
  rgb(value)
    .map((part) => part.toFixed(3))
    .join(' ')

function drawn({ path, fill, line, opacity }: Shape) {
  const how = line
    ? `${color(line.color)} RG ${line.width} w\n${steps(path)}\nS`
    : `${color(fill ?? paint.ink)} rg\n${steps(path)}\nf`
  return opacity === undefined ? how : `q /Pale gs\n${how}\nQ`
}

const codes = (text: string) => Buffer.from(text, 'utf16le').swap16().toString('hex').toUpperCase()
const utf16 = (text: string) => `<FEFF${codes(text)}>`
const hex = (value: number) => value.toString(16).toUpperCase().padStart(4, '0')

/** A whole font file with one empty letter, 500 wide and 1000 high. Written for this, so it has no owner. */
const emptyFont = Buffer.from(
  'AAEAAAAHAEAAAgAwY21hcAAMACYAAAB8AAAAJGdseWYAAAAAAAAAoAAAAARoZWFkYQtC2QAAAKQAAAA2aGhlYQTkAPwAAADcAAAAJGhtdHgB9AAAAAABAAAAAAZsb2NhAAAAAAAAAQgAAAAGbWF4cAADAAEAAAEQAAAAIAAAAAEAAwABAAAADAAEABgAAAACAAIAAAAA//8AAP//AAEAAAAAAAAAAQAAAAEAAAPcLwxfDzz1AAMD6AAAAAAAAAAAAAAAAAAAAAAAAP8GAfQC7gAAAAgAAgAAAAAAAAABAAAC7v8GAAAB9AAAAAAB9AABAAAAAAAAAAAAAAAAAAAAAQH0AAAAAAAAAAAAAAAAAAAAAQAAAAIAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAA==',
  'base64',
)

/**
 * The words once more, in letters that cannot be seen and know what they say. With them a search,
 * "copy" and a voice find the words, because every letter you see is a shape.
 */
function unseenWords(lines: Line[]) {
  const signs = [...new Set(lines.flatMap(({ words }) => [...words]))]
  const numbers = new Map(signs.map((sign, at) => [sign, hex(at + 1)]))
  const says = signs.map((sign, at) => `<${hex(at + 1)}> <${codes(sign)}>`)
  const groups = Array.from({ length: Math.ceil(says.length / 100) }, (_, at) =>
    says.slice(at * 100, at * 100 + 100),
  )
  return {
    write({ words, x, y, size, width }: Line) {
      const letters = [...words].map((sign) => numbers.get(sign))
      const stretch = (width / (letters.length * size * 0.5)) * 100
      return `BT 3 Tr /Unseen ${round(size)} Tf ${round(stretch)} Tz 1 0 0 -1 ${round(x)} ${round(y)} Tm <${letters.join('')}> Tj ET`
    },
    /** Every number leads to the one empty letter. */
    glyphs: Buffer.from(['0000', ...signs.map(() => '0001')].join(''), 'hex'),
    meanings: Buffer.from(
      [
        '/CIDInit /ProcSet findresource begin 12 dict begin begincmap',
        '/CIDSystemInfo <</Registry (Adobe) /Ordering (UCS) /Supplement 0>> def',
        '/CMapName /Adobe-Identity-UCS def /CMapType 2 def',
        '1 begincodespacerange <0000> <FFFF> endcodespacerange',
        ...groups.flatMap((group) => [`${group.length} beginbfchar`, ...group, 'endbfchar']),
        'endcmap CMapName currentdict /CMap defineresource pop end end',
      ].join('\n'),
    ),
  }
}

/**
 * One page, written by hand: shapes, at most one picture, and the same words once more as text
 * that nobody sees.
 */
export function writePdf({
  drawing: { title, shapes, lines, over, link },
  picture,
  madeAt,
}: {
  drawing: Drawing
  picture?: FlatPicture
  madeAt: Date
}) {
  const unseen = unseenWords(lines)
  const content = [
    `1 0 0 -1 0 ${page.height} cm`,
    '/Artifact BMC',
    ...shapes.map(drawn),
    ...(picture
      ? [
          `q ${round(picture.area.width)} 0 0 ${round(-picture.area.height)} ${round(picture.area.x)} ${round(picture.area.y + picture.area.height)} cm /Picture Do Q`,
        ]
      : []),
    'EMC',
    ...lines.flatMap((line, at) => [
      `/P <</MCID ${at} /ActualText ${utf16(line.words)}>> BDC`,
      drawn({ path: line.path, fill: line.fill }),
      unseen.write(line),
      'EMC',
    ]),
    ...(over.length ? ['/Artifact BMC', ...over.map(drawn), 'EMC'] : []),
  ].join('\n')

  const objects: Buffer[] = []
  const add = (head: string, body?: Buffer) => {
    objects.push(
      body
        ? Buffer.concat([
            Buffer.from(`<<${head} /Length ${body.length}>>\nstream\n`),
            body,
            Buffer.from('\nendstream'),
          ])
        : Buffer.from(head),
    )
    return objects.length
  }
  // The numbers of the first six are fixed, so the parts can name each other.
  add(
    '<</Type /Catalog /Pages 2 0 R /Lang (en) /MarkInfo <</Marked true>> /StructTreeRoot 6 0 R /ViewerPreferences <</DisplayDocTitle true>>>>',
  )
  add('<</Type /Pages /Kids [3 0 R] /Count 1>>')
  // After the lines: the font in five parts, the link, the picture.
  const fontAt = 8 + lines.length
  const linkAt = fontAt + 6
  add(
    `<</Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.width} ${page.height}] /Contents 4 0 R /StructParents 0 /Tabs /S /Resources <</Font <</Unseen ${fontAt} 0 R>> /ExtGState <</Pale <</ca 0.16>>>>${picture ? ` /XObject <</Picture ${linkAt + 1} 0 R>>` : ''}>> /Annots [${linkAt} 0 R]>>`,
  )
  add('/Filter /FlateDecode', deflateSync(content))
  const date = madeAt.toISOString().replace(/\D/g, '').slice(0, 14)
  add(`<</Title ${utf16(title)} /Author (KEC IT Club) /CreationDate (D:${date}Z)>>`)
  const parts = lines.map((_, at) => `${8 + at} 0 R`).join(' ')
  add(
    `<</Type /StructTreeRoot /K 7 0 R /ParentTree <</Nums [0 [${parts}] 1 ${8 + link.line} 0 R]>> /ParentTreeNextKey 2>>`,
  )
  add(`<</Type /StructElem /S /Document /P 6 0 R /K [${parts}]>>`)
  for (const [at] of lines.entries()) {
    const isLink = at === link.line
    const inside = isLink ? `[${at} <</Type /OBJR /Obj ${linkAt} 0 R>>]` : at
    add(`<</Type /StructElem /S /${isLink ? 'Link' : 'P'} /P 7 0 R /Pg 3 0 R /K ${inside}>>`)
  }
  add(
    `<</Type /Font /Subtype /Type0 /BaseFont /Unseen /Encoding /Identity-H /DescendantFonts [${fontAt + 1} 0 R] /ToUnicode ${fontAt + 2} 0 R>>`,
  )
  add(
    `<</Type /Font /Subtype /CIDFontType2 /BaseFont /Unseen /CIDSystemInfo <</Registry (Adobe) /Ordering (Identity) /Supplement 0>> /DW 500 /CIDToGIDMap ${fontAt + 3} 0 R /FontDescriptor ${fontAt + 4} 0 R>>`,
  )
  add('/Filter /FlateDecode', deflateSync(unseen.meanings))
  add('/Filter /FlateDecode', deflateSync(unseen.glyphs))
  add(
    `<</Type /FontDescriptor /FontName /Unseen /Flags 4 /FontBBox [0 -250 500 750] /ItalicAngle 0 /Ascent 750 /Descent -250 /CapHeight 750 /StemV 80 /FontFile2 ${fontAt + 5} 0 R>>`,
  )
  add(`/Length1 ${emptyFont.length}`, emptyFont)
  const { x, y, width, height } = link.area
  const corners = [x, page.height - y - height, x + width, page.height - y].map(round).join(' ')
  add(
    `<</Type /Annot /Subtype /Link /Rect [${corners}] /Border [0 0 0] /F 4 /StructParent 1 /Contents (Check this certificate) /A <</S /URI /URI (${link.href})>>>>`,
  )
  if (picture) {
    const { width, height, dots } = picture
    add(
      `/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /DecodeParms <</Predictor 15 /Colors 3 /Columns ${width}>>`,
      deflateSync(withPredictor(dots, width * 3)),
    )
  }

  const pieces = [Buffer.from('%PDF-1.7\n%\xff\xff\xff\xff\n', 'latin1')]
  let size = pieces[0]?.length ?? 0
  const starts = objects.map((object, at) => {
    const start = size
    const piece = Buffer.concat([
      Buffer.from(`${at + 1} 0 obj\n`),
      object,
      Buffer.from('\nendobj\n'),
    ])
    pieces.push(piece)
    size += piece.length
    return `${String(start).padStart(10, '0')} 00000 n \n`
  })
  pieces.push(
    Buffer.from(
      `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts.join('')}trailer\n<</Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R>>\nstartxref\n${size}\n%%EOF\n`,
    ),
  )
  return Buffer.concat(pieces)
}

/** Every row says how it differs from the one above. Rows of plain paper then take almost no space. */
function withPredictor(dots: Buffer, rowBytes: number) {
  const rows = dots.length / rowBytes
  const out = Buffer.alloc(dots.length + rows)
  for (let row = 0; row < rows; row++) {
    const from = row * rowBytes
    out[from + row] = 2
    for (let at = 0; at < rowBytes; at++) {
      const above = row ? (dots[from - rowBytes + at] ?? 0) : 0
      out[from + row + 1 + at] = (dots[from + at] ?? 0) - above
    }
  }
  return out
}
