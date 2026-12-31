import 'server-only'
import { createHash } from 'node:crypto'
import { env } from '../env'
import { logProblem } from '../log'
import { smallOf } from '../picture'
import { readCloudinaryUrl } from './cloudinary-url'

const account = readCloudinaryUrl(env.CLOUDINARY_URL)
export const hasCloudinary = account !== null

const patience = 20_000

type Values = Record<string, string>

/** https://cloudinary.com/documentation/authentication_signatures: sorted, joined, the secret at the end. */
export const signatureOf = (values: Values, secret: string, hash = 'sha256') =>
  createHash(hash)
    .update(
      Object.keys(values)
        .sort()
        .map((name) => `${name}=${values[name]!.replaceAll('&', '%26')}`)
        .join('&') + secret,
    )
    .digest('hex')

/** Never holds what Cloudinary said, because its message repeats what was signed. */
export class CloudinaryError extends Error {
  override name = 'CloudinaryError'
}

async function ask(action: 'upload' | 'destroy', values: Values, file?: Buffer) {
  if (!account) throw new CloudinaryError('CLOUDINARY_URL is not set.')
  const { key, secret, cloud } = account
  const signed = { ...values, timestamp: String(Math.floor(Date.now() / 1000)) }
  const form = new FormData()
  const all = { ...signed, api_key: key, signature: signatureOf(signed, secret) }
  for (const [name, value] of Object.entries(all)) form.set(name, value)
  if (file) form.set('file', new Blob([new Uint8Array(file)], { type: 'image/webp' }), 'photo.webp')

  let status = 0
  try {
    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/${action}`, {
      method: 'POST',
      body: form,
      redirect: 'error',
      signal: AbortSignal.timeout(patience),
    })
    status = response.status
    const answer: unknown = await response.json()
    if (response.ok && typeof answer === 'object' && answer)
      return answer as { [name: string]: unknown }
  } catch {
    // The same as an answer that makes no sense.
  }
  logProblem(`cloudinary.${action}`, { status: status || 'no answer' })
  throw new CloudinaryError(
    status ? `Cloudinary answered ${status}.` : 'Cloudinary did not answer.',
  )
}

const nameOf = (path: string) => path.replace(/\.webp$/, '')

/** Doing it again writes the same photo, so a lost answer does no harm. */
export async function uploadPhoto(path: string, file: Buffer) {
  const name = nameOf(path)
  const answer = await ask('upload', { public_id: name, overwrite: 'true' }, file)
  if (answer.public_id !== name)
    throw new CloudinaryError('Cloudinary gave the photo another name.')
}

/** Both sizes, also in the copies that Cloudinary keeps around the world. What is gone already counts as done. */
export async function deletePhoto(path: string) {
  for (const one of [path, smallOf(path)]) {
    const { result } = await ask('destroy', { public_id: nameOf(one), invalidate: 'true' })
    if (result !== 'ok' && result !== 'not found') {
      throw new CloudinaryError('Cloudinary did not delete the photo.')
    }
  }
}
