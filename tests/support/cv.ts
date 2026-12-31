import { PDFDocument } from 'pdf-lib'

/** A CV with a script and a program in it, as somebody with bad plans would send it. */
export async function badCv() {
  const doc = await PDFDocument.create()
  doc.addPage([300, 400]).drawText('Test Person, second semester')
  doc.addJavaScript('start', 'app.alert(1)')
  await doc.attach(Buffer.from('MZ a program'), 'cv.exe')
  return Buffer.from(await doc.save({ useObjectStreams: false }))
}
export const isBad = (pdf: Buffer) => /JavaScript|EmbeddedFile|cv\.exe/.test(pdf.toString('latin1'))
