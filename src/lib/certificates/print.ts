import 'server-only'
import { env } from '@/lib/env'
import { isPublic } from '@/lib/links'
import { siteUrl } from '@/lib/public-env'
import { type Certificate, drawCertificate } from './draw'
import { unprintable, voices } from './fonts'
import { writePdf } from './pdf'
import { flatSignatures } from './strip'

/** Made-up people and signatures: the mailbox and the database are both on this computer. */
const isPractice = Boolean(env.MAILPIT_URL) && !isPublic(env.SUPABASE_URL)

/** The address stands on the paper for years. So a site that only this computer can open makes none. */
export const canPrint = () => isPublic(siteUrl) || env.NODE_ENV === 'test' || isPractice

/** A letter that our fonts do not have would leave a hole over a signature. */
export async function canPrintAll({ person, event, length, sentence, signers }: Certificate) {
  const words = [person, event, length, sentence, ...signers.flatMap(Object.values)].join(' ')
  return unprintable(words, await voices()).length === 0
}

/** The only way to a real certificate. `signatures` are pictures in the order of the signers. */
export async function printCertificate(certificate: Certificate, signatures: Buffer[]) {
  if (!canPrint()) throw new Error('site_address_is_local')
  if (certificate.sample || !signatures.length) throw new Error('not_a_real_certificate')
  if (!(await canPrintAll(certificate))) throw new Error('unprintable')
  const drawing = await drawCertificate(certificate)
  const picture = await flatSignatures(drawing, certificate.id, signatures)
  return writePdf({ drawing, picture, madeAt: new Date() })
}

/** For a test and a look: never a signature, and a number that no check confirms. */
export async function printSample(certificate: Certificate) {
  const drawing = await drawCertificate({ ...certificate, sample: true })
  return writePdf({ drawing, madeAt: new Date() })
}
