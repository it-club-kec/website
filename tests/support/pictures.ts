import { crc32, deflateSync } from 'node:zlib'
import sharp from 'sharp'

/** A picture with stripes, so no two colors give the same file. */
export const pixels = (width: number, height: number, color = '#c6ff3a') =>
  sharp({ create: { width, height, channels: 3, background: color } })

export const asFile = (bytes: Buffer | string, name = 'photo.jpg', type = 'image/jpeg') =>
  new File([typeof bytes === 'string' ? bytes : new Uint8Array(bytes)], name, { type })

/** Taken with the phone on its side, and it says where. */
export const phonePhoto = (color: string) =>
  pixels(1200, 800, color)
    .withMetadata({ orientation: 6 })
    .withExifMerge({
      IFD0: { Model: 'Made-up phone' },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '27/1 42/1 0/1' },
    })
    .jpeg()
    .toBuffer()

function chunk(type: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)]
  size.writeUInt32BE(data.length)
  sum.writeUInt32BE(crc32(body))
  return Buffer.concat([size, body, sum])
}

/** About 100 KB that become 900 million pixels when somebody opens it. */
export function bomb() {
  const side = 30_000
  const header = Buffer.alloc(13)
  header.writeUInt32BE(side, 0)
  header.writeUInt32BE(side, 4)
  header[8] = 1
  const rows = deflateSync(Buffer.alloc((side / 8 + 1) * side))
  return Buffer.concat([
    Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'),
    chunk('IHDR', header),
    chunk('IDAT', rows),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
