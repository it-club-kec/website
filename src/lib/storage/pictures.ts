import 'server-only'
import { ActionProblem } from '../action-result'
import { adminDb } from '../db/admin'
import { must } from '../db/must'
import { smallOf } from '../picture'
import { CloudinaryError, hasCloudinary, uploadPhoto } from './cloudinary'

export type PictureBucket = 'site' | 'gallery'

/** More than the browser ever sends (1920 × 4000). The server holds every pixel in memory. */
const mostPixels = 8_000_000
const widest = { full: 1920, small: 640 }
/** Seconds. A photo of a person can stand in both places, and must be gone within the hour. */
const keptFor = 60 * 60

const refuse = (words: string) => new ActionProblem('invalid', undefined, { file: words })

/** Asked before anything opens the file, so a drawing with scripts or an odd format never gets that far. */
function startsLikePicture(file: Buffer) {
  const start = file.toString('latin1', 0, 12)
  return (
    start.startsWith('\xff\xd8\xff') ||
    start.startsWith('\x89PNG\r\n\x1a\n') ||
    /^RIFF[^]{4}WEBP$/.test(start)
  )
}

const broken = () => refuse('We cannot open this picture. Save it again or use another one.')

/** The checks for everything that somebody uploads. What it gives back is safe to draw. */
export async function openPicture(file: Buffer) {
  if (!startsLikePicture(file)) throw refuse('This is not a picture. Use a JPEG, PNG or WebP.')
  const { default: sharp } = await import('sharp')
  const { width, height } = await sharp(file)
    .metadata()
    .catch(() => Promise.reject(broken()))
  if (width * height > mostPixels) throw refuse('This picture is too large. Use a smaller one.')
  return sharp(file, { limitInputPixels: mostPixels }).timeout({ seconds: 10 })
}

/** Draws the picture again in two sizes. What hides in the file, such as the place of a photo, stays behind. */
export async function cleanPicture(file: Buffer) {
  const draw = async (from: Buffer, size: number, quality: number) =>
    (await openPicture(from))
      .autoOrient()
      .resize({ width: size, height: 8000, fit: 'inside', withoutEnlargement: true })
      .webp({ quality })
      .toBuffer({ resolveWithObject: true })
  await openPicture(file)
  try {
    const full = await draw(file, widest.full, 80)
    return { full, small: await draw(full.data, widest.small, 75) }
  } catch {
    throw broken()
  }
}

/** Both files first, then the word "ready". Doing it again writes the same files. */
export async function savePicture(
  { id, bucket, path }: { id: number; bucket: PictureBucket; path: string },
  { full, small }: Awaited<ReturnType<typeof cleanPicture>>,
) {
  const isPhoto = bucket === 'gallery' && hasCloudinary
  if (isPhoto && !must(await adminDb.rpc('media_at_cloudinary', { p_id: id }))) {
    throw new ActionProblem('changed')
  }
  const save = async (name: string, file: Buffer) => {
    if (isPhoto) return uploadPhoto(name, file)
    const { error } = await adminDb.storage.from(bucket).upload(name, file, {
      contentType: 'image/webp',
      cacheControl: String(keptFor),
      upsert: true,
    })
    if (error) throw error
  }
  try {
    await Promise.all([save(path, full.data), save(smallOf(path), small.data)])
  } catch (error) {
    if (!(error instanceof CloudinaryError)) throw error
    throw new ActionProblem(
      'failed',
      'The photo store does not answer. Nothing was added. Try again in a moment.',
    )
  }
  const { width, height, size } = full.info
  must(
    await adminDb.rpc('media_ready', {
      p_id: id,
      p_width: width,
      p_height: height,
      p_bytes: size,
    }),
  )
  return { width, height, store: isPhoto ? 'cloudinary' : 'supabase' }
}
