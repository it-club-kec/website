import 'server-only'
import type { Shape } from './designs'
import type { Area, Drawing } from './draw'
import { outlines, shape, voices } from './fonts'
import type { FlatPicture } from './pdf'
import { flatShape } from './svg'
import { paint } from './colors'

const dotsPerPoint = 300 / 72

const around = (areas: Area[]): Area => {
  const x = Math.min(...areas.map((area) => area.x))
  const y = Math.min(...areas.map((area) => area.y))
  return {
    x,
    y,
    width: Math.max(...areas.map((area) => area.x + area.width)) - x,
    height: Math.max(...areas.map((area) => area.y + area.height)) - y,
  }
}

const markup = (shapes: Shape[]) =>
  shapes
    .map(flatShape)
    .map(
      ({ d, fill, stroke, strokeWidth, opacity }) =>
        `<path d="${d}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${strokeWidth}"` : ''}${opacity === undefined ? '' : ` opacity="${opacity}"`}/>`,
    )
    .join('')

/**
 * Paper, artwork and signatures become one flat picture without see-through parts, and the number
 * of this certificate runs through every signature. So a signature that somebody cuts out of the
 * file still says which certificate it came from.
 */
export async function flatSignatures(
  { shapes, places, pen }: Drawing,
  id: string,
  signatures: Buffer[],
): Promise<FlatPicture | undefined> {
  if (!signatures.length) return undefined
  if (signatures.length !== places.length) throw new Error('signature_missing')
  const { default: sharp } = await import('sharp')
  const area = around(places)
  const { code } = await voices()
  const number = shape(`${id}   `.repeat(12), code)
  const ids: Shape[] = places.flatMap(({ x, y, width }) =>
    [14, 28].map((down) => ({
      path: outlines(
        { ...number, glyphs: number.glyphs.filter((glyph) => (glyph.x + 1) * 4 < width) },
        x,
        y + down,
        4,
      ),
      fill: pen,
      opacity: 0.22,
    })),
  )
  const inks =
    pen === paint.ink
      ? signatures
      : await Promise.all(
          signatures.map((one) =>
            sharp(one).ensureAlpha().negate({ alpha: false }).png().toBuffer(),
          ),
        )
  const pictures = places.map(
    ({ x, y, width, height }, at) =>
      `<image x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="xMidYMax meet" href="data:image/png;base64,${inks[at]?.toString('base64')}"/>`,
  )
  const drawing = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${area.x} ${area.y} ${area.width} ${area.height}" width="${Math.round(area.width * dotsPerPoint)}" height="${Math.round(area.height * dotsPerPoint)}"><rect x="${area.x}" y="${area.y}" width="100%" height="100%" fill="${paint.white}"/>${markup(shapes)}${pictures.join('')}${markup(ids)}</svg>`
  const { data, info } = await sharp(Buffer.from(drawing))
    .flatten({ background: paint.white })
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true })
  return { area, width: info.width, height: info.height, dots: data }
}
