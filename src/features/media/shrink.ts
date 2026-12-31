import { mostBytes } from './limits'

const toFile = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<File | null>((done) =>
    canvas.toBlob(
      (blob) => done(blob?.type === type ? new File([blob], 'picture', { type }) : null),
      type,
      quality,
    ),
  )

/**
 * Makes a photo from a phone small enough to send. A picture that is small already goes as it is,
 * so it is not drawn twice. Null means the browser cannot open it.
 */
export async function shrink(
  file: File,
  { widest, tallest } = { widest: 1920, tallest: 4000 },
): Promise<File | null> {
  const image = await createImageBitmap(file).catch(() => null)
  if (!image) return null
  const fits = Math.min(1, widest / image.width, tallest / image.height)
  if (fits === 1 && file.size <= mostBytes) return file

  const canvas = document.createElement('canvas')
  const pen = canvas.getContext('2d')
  if (!pen) return null
  for (const [scale, quality] of [
    [1, 0.85],
    [1, 0.7],
    [0.75, 0.7],
    [0.5, 0.7],
  ] as const) {
    canvas.width = Math.max(1, Math.round(image.width * fits * scale))
    canvas.height = Math.max(1, Math.round(image.height * fits * scale))
    pen.drawImage(image, 0, 0, canvas.width, canvas.height)
    let small = await toFile(canvas, 'image/webp', quality)
    if (!small) {
      // Safari cannot write WebP. JPEG knows no see-through, which would turn black.
      pen.globalCompositeOperation = 'destination-over'
      pen.fillStyle = 'white'
      pen.fillRect(0, 0, canvas.width, canvas.height)
      pen.globalCompositeOperation = 'source-over'
      small = await toFile(canvas, 'image/jpeg', quality)
    }
    if (small && small.size <= mostBytes) return small
  }
  return null
}
