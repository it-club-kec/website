import { deflateSync } from 'node:zlib'
import { PDFDict, PDFDocument, PDFName, PDFString, type PDFPage } from 'pdf-lib'
import { expect, test, vi } from 'vitest'
import { cleanCv } from './cvs'

vi.mock('../db/admin', () => ({ adminDb: {} }))

async function makePdf(change: (doc: PDFDocument, page: PDFPage) => unknown = () => {}, pages = 1) {
  const doc = await PDFDocument.create()
  for (let at = 0; at < pages; at += 1) doc.addPage([300, 400]).drawText(`Page ${at + 1}`)
  await change(doc, doc.getPage(0))
  return Buffer.from(await doc.save({ useObjectStreams: false }))
}
const wordsFor = (file: Buffer) =>
  cleanCv(file).then(
    () => 'taken',
    (error: { fields?: { cv?: string } }) => error.fields?.cv,
  )
/** All objects as text, so nothing hides in a packed part. */
async function inside(pdf: Buffer) {
  const doc = await PDFDocument.load(pdf)
  return doc.context
    .enumerateIndirectObjects()
    .map(([, item]) => item.toString())
    .join('\n')
}
const script = { Type: 'Action', S: 'JavaScript', JS: PDFString.of('app.alert(1)') }

test('a normal CV keeps its pages, its text and its web links', async () => {
  const pdf = await makePdf((doc, page) => {
    const link = { S: 'URI', URI: PDFString.of('https://github.com/somebody') }
    page.node.set(
      PDFName.of('Annots'),
      doc.context.obj([{ Subtype: 'Link', Rect: [10, 20, 110, 40], A: link }]),
    )
  }, 2)
  const clean = await cleanCv(pdf)
  const doc = await PDFDocument.load(clean)
  expect(doc.getPages().map((page) => page.getSize())).toEqual([
    { width: 300, height: 400 },
    { width: 300, height: 400 },
  ])
  const text = await inside(clean)
  expect(text).toContain('(https://github.com/somebody)')
  expect(text).toContain('/Helvetica')
  expect(doc.getPage(0).node.Contents()).toBeDefined()
})

test('scripts, attached files, forms and programs to start stay behind', async () => {
  const pdf = await makePdf(async (doc, page) => {
    const { context, catalog } = doc
    doc.addJavaScript('start', 'app.alert(1)')
    await doc.attach(Buffer.from('MZ a program'), 'cv.exe')
    doc.getForm().createTextField('secret').addToPage(page)
    catalog.set(PDFName.of('OpenAction'), context.obj(script))
    page.node.set(PDFName.of('AA'), context.obj({ O: script }))
    const annots = page.node.lookup(PDFName.of('Annots')) as unknown as {
      push: (x: PDFDict) => void
    }
    const start = { S: 'Launch', F: PDFString.of('cmd.exe') }
    annots.push(context.obj({ Subtype: 'Link', Rect: [0, 0, 9, 9], A: start }))
    annots.push(context.obj({ Subtype: 'Link', Rect: [0, 0, 9, 9], A: script }))
    const trick = { S: 'URI', URI: PDFString.of('javascript:alert(1)') }
    annots.push(context.obj({ Subtype: 'Link', Rect: [0, 0, 9, 9], A: trick }))
  })
  const bad =
    /JavaScript|javascript|OpenAction|EmbeddedFile|Launch|AcroForm|\/AA|cmd\.exe|cv\.exe|Widget/
  expect(await inside(pdf)).toMatch(bad)
  expect(await inside(await cleanCv(pdf))).not.toMatch(bad)
})

test('what stands before or behind the PDF is not in the new one', async () => {
  const pdf = Buffer.concat([
    Buffer.from('<script>alert(1)</script>\n'),
    await makePdf(),
    Buffer.from('\nPK\x03\x04 hidden archive'),
  ])
  const clean = await cleanCv(pdf)
  expect(clean.subarray(0, 5).toString()).toBe('%PDF-')
  expect(clean.includes('<script>')).toBe(false)
  expect(clean.includes('hidden archive')).toBe(false)
})

test('other files with the name of a PDF are refused', async () => {
  const notPdf = 'This is not a PDF. Save your CV as a PDF and choose it again.'
  for (const start of ['MZ\x90\x00', 'PK\x03\x04', '<html><script>', '\x89PNG\r\n\x1a\n']) {
    expect(await wordsFor(Buffer.from(start.padEnd(4000, 'x'), 'latin1'))).toBe(notPdf)
  }
  expect(await wordsFor(Buffer.from('%PDF-1.7\nnothing here'))).toMatch(/^We cannot open this PDF/)
})

test('more than ten pages and a password are refused', async () => {
  expect(await wordsFor(await makePdf(undefined, 11))).toMatch(/more than 10 pages/)
  const locked = await makePdf((doc) => {
    doc.context.trailerInfo.Encrypt = doc.context.register(
      doc.context.obj({ Filter: 'Standard', V: 1, R: 2 }),
    )
  })
  expect(await wordsFor(locked)).toMatch(/has a password/)
})

test('a small file that unpacks to a huge one is refused', async () => {
  const packed = deflateSync(Buffer.alloc(300_000_000, ' '))
  expect(packed.length).toBeLessThan(2_000_000)
  const bomb = Buffer.concat([
    Buffer.from(
      `%PDF-1.7\n1 0 obj\n<< /Type /ObjStm /N 1 /First 5 /Filter /FlateDecode /Length ${packed.length} >>\nstream\n`,
    ),
    packed,
    Buffer.from('\nendstream\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF'),
  ])
  expect(await wordsFor(bomb)).toMatch(/^We cannot open this PDF/)
})

test('a file made to keep the computer busy is stopped in time', { timeout: 20_000 }, async () => {
  const slow = Buffer.from(`%PDF-1.7\n${'1'.repeat(1_900_000)}`)
  const start = Date.now()
  expect(await wordsFor(slow)).toMatch(/^We cannot open this PDF/)
  expect(Date.now() - start).toBeLessThan(12_000)
})
