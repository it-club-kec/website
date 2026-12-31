import 'server-only'
import { Worker } from 'node:worker_threads'
import { ActionProblem } from '../action-result'
import { adminDb } from '../db/admin'

const problems = {
  kind: 'This is not a PDF. Save your CV as a PDF and choose it again.',
  broken: 'We cannot open this PDF. Save it again as a PDF, or leave it out.',
  locked: 'This PDF has a password. Save it without one and choose it again.',
  long: 'This CV has more than 10 pages. Send a shorter one.',
  large: 'This CV is too large. Use one under 2 MB.',
}
type Problem = keyof typeof problems
const refuse = (problem: Problem) =>
  new ActionProblem('invalid', undefined, { cv: problems[problem] })

const mostSeconds = 8
const largest = 3 * 1024 * 1024

/**
 * Draws up a new PDF with only the pages of the one that somebody sent, so a script or a file hidden in it does not
 * come along. A file made to hang or fill the memory can do that only in its own thread, which we stop.
 */
export async function cleanCv(file: Buffer) {
  if (!file.subarray(0, 1024).includes('%PDF-')) throw refuse('kind')
  const worker = new Worker(new URL('./clean-pdf.worker.mjs', import.meta.url), {
    // In an object, because the build adds its own values to it.
    workerData: { bytes: new Uint8Array(file) },
    env: {},
    resourceLimits: { maxOldGenerationSizeMb: 256, maxYoungGenerationSizeMb: 32 },
  })
  let stop: NodeJS.Timeout | undefined
  try {
    const { pdf, problem } = await new Promise<{ pdf?: Uint8Array; problem?: Problem }>((done) => {
      const broken = () => done({ problem: 'broken' })
      stop = setTimeout(broken, mostSeconds * 1000)
      worker.once('message', done).once('error', broken).once('exit', broken)
    })
    if (!pdf) throw refuse(problem ?? 'broken')
    if (pdf.length > largest) throw refuse('large')
    return Buffer.from(pdf)
  } finally {
    clearTimeout(stop)
    void worker.terminate()
  }
}

const bucket = () => adminDb.storage.from('cvs')

export async function saveCv(file: string, pdf: Buffer) {
  const { error } = await bucket().upload(`${file}.pdf`, pdf, {
    contentType: 'application/pdf',
    cacheControl: '0',
  })
  if (error) throw error
}

/** Null when the file is gone. */
export async function readCv(file: string) {
  const { data } = await bucket().download(`${file}.pdf`)
  return data && Buffer.from(await data.arrayBuffer())
}
