import 'server-only'
import { env } from './env'
import { drawnCover, smallOf, type Picture } from './picture'
import { photoFolder, readCloudinaryUrl } from './storage/cloudinary-url'

const photos = readCloudinaryUrl(env.CLOUDINARY_URL)

type MediaRow = {
  bucket: string
  /** Ask for it wherever a row can be a photo of the gallery. Everything else lies in Supabase. */
  store?: string
  path: string
  alt: string
  width: number | null
  height: number | null
}

/** Nothing for a picture that was deleted or not checked yet, because the database hides its row. */
export function uploadedPicture(media: MediaRow | null): Picture | null {
  if (!media?.width || !media.height) return null
  const { bucket, store, path, alt, width, height } = media
  if (store === 'cloudinary' && !photos) return null
  const src =
    store === 'cloudinary' && photos
      ? photoFolder(photos.cloud) + path
      : new URL(`/storage/v1/object/public/${bucket}/${path}`, env.SUPABASE_URL).href
  return { src, small: smallOf(src), width, height, alt }
}

export const coverPicture = (media: MediaRow | null, key: string | null) =>
  (media?.bucket === 'site' && uploadedPicture(media)) || drawnCover(key)
