import 'server-only'
import { adminDb } from '../db/admin'
import { openPicture } from './pictures'

/** Twice the widest card. Smaller files also show faster when somebody points at the mascot. */
const side = 640

const bucket = () => adminDb.storage.from('people')
export const photoFile = (file: string) => `${file}.webp`

/** Draws the photo again from what the browser sent, so nothing hidden in it stays. See-through parts stay see-through. */
export const drawPhoto = async (photo: Buffer) =>
  (await openPicture(photo))
    .autoOrient()
    .resize(side, side, { fit: 'cover' })
    .webp({ quality: 80 })
    .toBuffer()

export async function savePhoto(file: string, data: Buffer) {
  const { error } = await bucket().upload(photoFile(file), data, {
    contentType: 'image/webp',
    cacheControl: '0',
  })
  if (error) throw error
}

/** Null when the file is gone. */
export async function readPhoto(name: string) {
  const { data } = await bucket().download(name)
  return data && Buffer.from(await data.arrayBuffer())
}
