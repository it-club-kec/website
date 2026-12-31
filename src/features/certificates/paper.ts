import 'server-only'
import { designs, page, type DesignKey } from '@/lib/certificates/designs'
import { type Certificate, drawCertificate, sampleId, type Signer } from '@/lib/certificates/draw'
import { unprintable, voices } from '@/lib/certificates/fonts'
import { flatDrawing } from '@/lib/certificates/svg'

type Paper = Pick<Certificate, 'date' | 'from' | 'length' | 'sentence' | 'design'> & {
  title: string
}

/** WS27: two letters of the design and the year. */
export const prefixOf = (design: DesignKey, date: string) =>
  designs[design].letters + date.slice(2, 4)

export const standIn = 'Participant name'

/** Without a person it shows a name and a number that nobody has. */
export function certificateOf(
  { title, date, from, length, sentence, design }: Paper,
  signers: Signer[],
  person?: { name: string; number: string },
): Certificate {
  return {
    id: person?.number ?? sampleId(prefixOf(design, date)),
    person: person?.name ?? standIn,
    event: title,
    date,
    from,
    length,
    sentence,
    design,
    signers,
  }
}

const safe = (text: string) => text.replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`)

/** A picture of the paper. There is never a signature in it, only the empty lines. */
export async function pictureOf(certificate: Certificate) {
  const shapes = flatDrawing(await drawCertificate(certificate)).map(
    ({ d, fill, stroke, strokeWidth, opacity }) =>
      `<path d="${d}"${[
        ['fill', fill],
        ['stroke', stroke],
        ['stroke-width', strokeWidth],
        ['opacity', opacity],
      ]
        .map(([name, value]) => (value === undefined ? '' : ` ${name}="${value}"`))
        .join('')}/>`,
  )
  const paper = designs[certificate.design].paper
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${page.width} ${page.height}"><title>${safe(certificate.person)}</title><path fill="${paper}" d="M0 0H${page.width}V${page.height}H0Z"/>${shapes.join('')}</svg>`
}

/** The letters our fonts do not have, such as an emoji or Chinese. They would leave a hole. */
export async function missingLetters(text: string) {
  return unprintable(text, await voices())
}
export const cannotPrint = (letters: string[]) =>
  `We cannot print ${letters.slice(0, 5).join(' ')}. Use Latin or Nepali letters.`
