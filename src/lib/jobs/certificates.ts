import 'server-only'
import { designs, isDesign } from '../certificates/designs'
import { canPrint, canPrintAll, printCertificate } from '../certificates/print'
import { fillWords } from '../certificates/words'
import { adminDb } from '../db/admin'
import { must } from '../db/must'
import type { Database } from '../db/types'
import { dailyEmails, type Outcome, sendEmail, sendingWay } from '../email/send'
import { certificateReady } from '../email/templates'
import { certificateLink } from '../links'
import { dropCertificate, readCertificate, saveCertificate } from '../storage/certificates'
import { openSignature } from '../storage/signatures'
import { formatDay } from '../time'

/** The queue leaves 12 seconds for one job. The last certificate may start this late. */
const lastStartMs = 7_000
/** Most of the time goes into waiting for the file storage and the database, so a few run side by side. */
const sideBySide = 4

/**
 * Makes the certificates of one approval. The database hands them out one by one, and with them the
 * place of the signatures. Whatever stops this worker, the next one goes on with the rest.
 */
export async function makeCertificates({ approval }: { approval: string }): Promise<Outcome> {
  if (!canPrint()) {
    return { result: 'failed', note: 'NEXT_PUBLIC_SITE_URL is not a public address.' }
  }
  const started = Date.now()
  const opened = new Map<string, Promise<Buffer>>()
  const open = (path: string) => {
    const known = opened.get(path) ?? openSignature(path)
    opened.set(path, known)
    return known
  }
  async function line(): Promise<Outcome> {
    while (Date.now() - started < lastStartMs) {
      const [next] = must(await adminDb.rpc('certificate_next', { p_approval: approval }))
      if (!next) return { result: 'done' }
      const problem = await makeOne(approval, next, open)
      if (problem) return { result: 'failed', note: problem }
    }
    return { result: 'soon', note: 'The rest comes in a moment.' }
  }
  const lines = await Promise.allSettled(Array.from({ length: sideBySide }, line))
  const broken = lines.find((one) => one.status === 'rejected')
  if (broken) throw broken.reason
  const outcomes = lines.flatMap((one) => (one.status === 'fulfilled' ? [one.value] : []))
  return (
    outcomes.find(({ result }) => result === 'failed') ??
    outcomes.find(({ result }) => result === 'soon') ?? { result: 'done' }
  )
}

type Next = Database['public']['Functions']['certificate_next']['Returns'][number]

/** Gives a problem that another try would not solve. */
async function makeOne(approval: string, next: Next, open: (path: string) => Promise<Buffer>) {
  const { template: design, signature_paths: paths, signer_names: names, file_path: path } = next
  if (!isDesign(design) || !paths?.length || paths.length !== names.length) {
    return 'The design or a signature is gone.'
  }
  const certificate = {
    id: next.public_id,
    person: next.person_name,
    event: next.event_title,
    date: next.event_date,
    from: next.starts_on,
    length: next.length,
    sentence: next.sentence,
    design,
    signers: names.map((name, at) => ({ name, title: next.signer_titles[at] ?? '' })),
  }
  if (!(await canPrintAll(certificate))) return 'A name has letters that we cannot print.'
  await saveCertificate(
    path,
    await printCertificate(certificate, await Promise.all(paths.map(open))),
  )
  const isTaken = must(
    await adminDb.rpc('certificate_made', {
      p_approval: approval,
      p_certificate: next.certificate_id,
      p_file_path: path,
    }),
  )
  // Changed or cancelled while it was being made. The queue deletes it later too, if this fails.
  if (!isTaken) await dropCertificate(path)
}

export async function sendCertificate(
  { certificate: id, version }: { certificate: number; version: number },
  lastTry: boolean,
): Promise<Outcome> {
  const [letter] = must(
    await adminDb.rpc('certificate_letter', {
      p_id: id,
      p_version: version,
      p_bulk_daily: dailyEmails.bulk,
    }),
  )
  if (!letter)
    return { result: 'done', note: 'This certificate was cancelled or sent another way.' }
  if (letter.is_off) return { result: 'later', note: 'Certificates are switched off.' }
  // The mailbox of the club has another limit, and sendEmail asks for it.
  if (letter.is_full && sendingWay.getStore() !== 'gmail')
    return { result: 'quota', note: 'The daily limit is used up.' }
  const person = { name: letter.person_name, number: letter.public_id }
  const outcome = await sendEmail({
    key: `certificate/${letter.public_id}/v${version}`,
    kind: 'certificate',
    to: letter.email,
    content: certificateReady({
      name: person.name,
      kind: isDesign(letter.template) ? designs[letter.template].heading : 'Certificate',
      event: `${letter.event_title}, ${formatDay(`${letter.event_date}T12:00:00Z`)}`,
      number: person.number,
      link: certificateLink({ id: letter.public_id, version }),
      subject: fillWords(letter.subject, person),
      message: fillWords(letter.message, person),
    }),
    group: 'bulk',
    lastTry,
    attachments: [
      {
        name: `certificate-${letter.public_id}.pdf`,
        type: 'application/pdf',
        content: await readCertificate(letter.file_path),
      },
    ],
  })
  const isBlocked = outcome.result === 'done' && Boolean(outcome.note)
  const isOver = outcome.result === 'failed' || (outcome.result === 'retry' && lastTry)
  if (outcome.result === 'done' || isOver) {
    must(
      await adminDb.rpc('certificate_sent', {
        p_id: id,
        p_version: version,
        p_ok: outcome.result === 'done' && !isBlocked,
      }),
    )
  }
  return outcome
}
