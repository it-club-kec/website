import { parentPort, workerData } from 'node:worker_threads'
import { inflateSync } from 'node:zlib'
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFObjectStreamParser,
  PDFRawStream,
  PDFStream,
  PDFString,
  PDFXRefStreamParser,
} from 'pdf-lib'

const mostPages = 10
const mostUnpacked = 20_000_000

const name = (text) => PDFName.of(text)
class Refused extends Error {}

/** A small file can unpack to gigabytes. pdf-lib unpacks these two kinds with no limit, so we look first. */
let unpacked = 0
let isTooBig = false
for (const Parser of [PDFObjectStreamParser, PDFXRefStreamParser]) {
  const open = Parser.forStream
  Parser.forStream = (stream, ...rest) => {
    const filter = stream.dict.lookup(name('Filter'))
    const only = filter instanceof PDFArray && filter.size() === 1 ? filter.lookup(0) : filter
    if (filter && only !== name('FlateDecode')) {
      isTooBig = true
      throw new Error('filter')
    }
    try {
      unpacked += filter
        ? inflateSync(stream.contents, { maxOutputLength: mostUnpacked }).length
        : stream.contents.length
      if (unpacked > mostUnpacked) throw new Error('size')
    } catch (error) {
      isTooBig = true
      throw error
    }
    return open(stream, ...rest)
  }
}

const pageParts = new Set(
  [
    'Type',
    'Parent',
    'MediaBox',
    'CropBox',
    'Rotate',
    'Resources',
    'Contents',
    'Group',
    'UserUnit',
  ].map(name),
)

/** The address of a plain web or email link. Everything else that a click could do is left out. */
function addressOf(note) {
  if (!(note instanceof PDFDict) || note.lookup(name('Subtype')) !== name('Link')) return null
  const action = note.lookup(name('A'))
  if (!(action instanceof PDFDict) || action.lookup(name('S')) !== name('URI')) return null
  const uri = action.lookup(name('URI'))
  if (!(uri instanceof PDFString || uri instanceof PDFHexString)) return null
  const address = uri.decodeText()
  return /^(https?:\/\/|mailto:)[\x21-\x7e]{1,1000}$/i.test(address) ? address : null
}

function linksOf(page) {
  const notes = page.node.lookup(name('Annots'))
  if (!(notes instanceof PDFArray)) return []
  return Array.from({ length: Math.min(notes.size(), 200) }, (_, at) => notes.lookup(at)).flatMap(
    (note) => {
      const address = addressOf(note)
      const box = address && note.lookup(name('Rect'))
      if (!(box instanceof PDFArray) || box.size() !== 4) return []
      return [{ address, box: box.asRectangle() }]
    },
  )
}

/** A new PDF with only the pages of the old one: no scripts, forms, attached files or hidden notes. */
async function clean(bytes) {
  const old = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false })
  if (isTooBig) throw new Refused('broken')
  if (old.isEncrypted) throw new Refused('locked')
  const pages = old.getPages()
  if (pages.length === 0) throw new Refused('broken')
  if (pages.length > mostPages) throw new Refused('long')

  const links = pages.map(linksOf)
  for (const { node } of pages) {
    for (const key of node.keys()) if (!pageParts.has(key)) node.delete(key)
  }
  const fresh = await PDFDocument.create({ updateMetadata: false })
  for (const page of await fresh.copyPages(old, old.getPageIndices())) fresh.addPage(page)
  fresh.getPages().forEach((page, at) => {
    for (const { address, box } of links[at]) {
      const { x, y, width, height } = box
      page.node.addAnnot(
        fresh.context.register(
          fresh.context.obj({
            Type: 'Annot',
            Subtype: 'Link',
            Rect: [x, y, x + width, y + height],
            Border: [0, 0, 0],
            A: { Type: 'Action', S: 'URI', URI: PDFString.of(address.replace(/[\\()]/g, '\\$&')) },
          }),
        ),
      )
    }
  })
  for (const [ref, item] of fresh.context.enumerateIndirectObjects()) {
    const dict = item instanceof PDFStream ? item.dict : item instanceof PDFDict ? item : null
    if (dict?.lookup(name('Type')) === name('EmbeddedFile')) fresh.context.delete(ref)
    // A stream can also point to a file or an address outside of the PDF.
    if (item instanceof PDFRawStream) {
      for (const key of ['F', 'FFilter', 'FDecodeParms', 'AF', 'Metadata', 'OPI', 'Ref', 'PS']) {
        item.dict.delete(name(key))
      }
    }
  }
  return fresh.save({ updateFieldAppearances: false })
}

console.warn = () => {}
clean(workerData.bytes).then(
  (pdf) => parentPort.postMessage({ pdf }),
  (error) =>
    parentPort.postMessage({ problem: error instanceof Refused ? error.message : 'broken' }),
)
