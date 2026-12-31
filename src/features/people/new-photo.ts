/** The chosen square. `preview` is the same photo as an address. */
export type NewPhoto = { photo: File; preview: string }

export const photoSide = 640

/** The middle of the part that shows, as a share of the photo, and how much closer it is than the whole. */
export type Part = { x: number; y: number; zoom: number }
export const wholePhoto: Part = { x: 0.5, y: 0.5, zoom: 1 }

const between = (low: number, value: number, high: number) => Math.min(Math.max(value, low), high)

/** The square in pixels of the photo. It never leaves the photo. */
export function squareOf({ width, height }: { width: number; height: number }, part: Part) {
  const side = Math.min(width, height) / part.zoom
  return {
    side,
    left: between(0, part.x * width - side / 2, width - side),
    top: between(0, part.y * height - side / 2, height - side),
  }
}

/** The same part with its middle where the square can really be, so the next move starts at once. */
export function insidePhoto(size: { width: number; height: number }, part: Part): Part {
  const { side, left, top } = squareOf(size, part)
  return { ...part, x: (left + side / 2) / size.width, y: (top + side / 2) / size.height }
}

/** A JPEG is smaller, but it cannot be see-through. */
export async function newPhoto(canvas: HTMLCanvasElement): Promise<NewPhoto> {
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, photoSide, photoSide)
  let isSeeThrough = false
  for (let at = 3; at < data.length && !isSeeThrough; at += 4) isSeeThrough = data[at]! < 255
  const type = isSeeThrough ? 'image/webp' : 'image/jpeg'
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.92))
  if (!blob) throw new Error('This browser cannot save the photo.')
  return {
    photo: new File([blob], 'photo', { type: blob.type }),
    preview: canvas.toDataURL(type, 0.92),
  }
}
