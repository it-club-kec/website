import 'server-only'
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes, randomUUID } from 'node:crypto'
import { ActionProblem } from '../action-result'
import { adminDb } from '../db/admin'
import { env } from '../env'

/**
 * The only place that opens a signature. What it returns goes into a finished certificate and
 * nowhere else: not into an answer, an address or a log.
 */

const bucket = () => adminDb.storage.from('signatures')
const key = () =>
  Buffer.from(hkdfSync('sha256', env.SIGNATURE_ENCRYPTION_KEY, '', 'kec-signature-file', 32))
const sizes = { version: 1, nonce: 12, tag: 16 }

/** The name of the file is part of the lock, so one file cannot take the place of another. */
export function lock(picture: Buffer, path: string) {
  const nonce = randomBytes(sizes.nonce)
  const cipher = createCipheriv('aes-256-gcm', key(), nonce).setAAD(Buffer.from(path))
  const body = Buffer.concat([cipher.update(picture), cipher.final()])
  return Buffer.concat([Buffer.of(sizes.version), nonce, cipher.getAuthTag(), body])
}

export function unlock(file: Buffer, path: string) {
  const [, nonceEnd, tagEnd] = [1, 1 + sizes.nonce, 1 + sizes.nonce + sizes.tag] as const
  if (file[0] !== sizes.version || file.length <= tagEnd) throw new Error('signature_unreadable')
  try {
    const opener = createDecipheriv('aes-256-gcm', key(), file.subarray(1, nonceEnd), {
      authTagLength: sizes.tag,
    })
    opener.setAAD(Buffer.from(path)).setAuthTag(file.subarray(nonceEnd, tagEnd))
    return Buffer.concat([opener.update(file.subarray(tagEnd)), opener.final()])
  } catch {
    throw new Error('signature_unreadable')
  }
}

const refuse = (words: string) => new ActionProblem('invalid', undefined, { file: words })
const mostPixels = 8_000_000

/** Makes dark ink on nothing: the paper behind the pen disappears, also in a photo with a shadow. */
export async function cleanSignature(file: Buffer) {
  const start = file.toString('latin1', 0, 12)
  const isPicture =
    start.startsWith('\xff\xd8\xff') ||
    start.startsWith('\x89PNG\r\n\x1a\n') ||
    /^RIFF[^]{4}WEBP$/.test(start)
  if (!isPicture) throw refuse('This is not a picture. Use a JPEG, PNG or WebP.')
  const { default: sharp } = await import('sharp')
  const { data, info } = await sharp(file, { limitInputPixels: mostPixels })
    .timeout({ seconds: 10 })
    .autoOrient()
    .resize({ width: 900, height: 450, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: 'white' })
    .greyscale()
    .normalise({ lower: 1, upper: 60 })
    .toColourspace('b-w')
    .raw()
    .toBuffer({ resolveWithObject: true })
    .catch(() => Promise.reject(refuse('We cannot open this picture. Use another one.')))
  const dots = Buffer.alloc(info.width * info.height * 4)
  let inked = 0
  for (let at = 0; at < info.width * info.height; at += 1) {
    const dark = 255 - data[at * info.channels]!
    // Light grey is paper, dark grey is ink, and the edge between them stays soft.
    const ink = Math.max(0, Math.min(255, Math.round((dark - 70) * 2)))
    if (ink > 128) inked += 1
    dots.set([26, 26, 26, ink], at * 4)
  }
  const share = inked / (info.width * info.height)
  if (share < 0.001) throw refuse('We see no signature in this picture. Use a darker pen.')
  if (share > 0.4) throw refuse('This picture is too dark. Sign on white paper and try again.')
  return sharp(dots, { raw: { width: info.width, height: info.height, channels: 4 } })
    .trim({ background: { r: 26, g: 26, b: 26, alpha: 0 } })
    .png()
    .toBuffer()
}

export async function saveSignature(picture: Buffer) {
  const path = `${randomUUID()}.bin`
  const { error } = await bucket().upload(path, lock(picture, path), {
    contentType: 'application/octet-stream',
    cacheControl: '0',
  })
  if (error) throw error
  return path
}

export async function openSignature(path: string) {
  const { data, error } = await bucket().download(path)
  if (error) throw error
  return unlock(Buffer.from(await data.arrayBuffer()), path)
}

/** The database asked the queue for the same, so a failure here is no problem. */
export const dropSignature = async (path: string) => void (await bucket().remove([path]))
