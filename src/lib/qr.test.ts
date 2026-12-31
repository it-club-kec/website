import read from 'qr/decode.js'
import { expect, it } from 'vitest'
import { ticketCode } from './links'
import { qrPicture } from './qr'

/** Draws the picture as a camera would see it: black on white, six dots for each square. */
function seen({ size, path }: ReturnType<typeof qrPicture>) {
  const scale = 6
  const width = size * scale
  const data = new Uint8ClampedArray(width * width * 4).fill(255)
  for (const [, x, y] of path.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
    for (let dot = 0; dot < scale * scale; dot++) {
      const row = Number(y) * scale + Math.floor(dot / scale)
      const at = (row * width + Number(x) * scale + (dot % scale)) * 4
      data.fill(0, at, at + 3)
    }
  }
  return { width, height: width, data }
}

it('draws codes that the scanner of the check-in page reads', () => {
  for (let version = 1; version <= 25; version++) {
    const code = ticketCode({ id: '0b8f6f8e-6f0e-4b0e-9d5c-0f7a1b2c3d4e', version })
    expect(read(seen(qrPicture(code)))).toBe(code)
  }
})
