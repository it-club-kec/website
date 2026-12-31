import 'server-only'
import encodeQR from 'qr'

/** `path` draws every dark square in a picture of `size` by `size` units, with the white edge a camera needs. */
export type QrPicture = { size: number; path: string }

/** Drawn on the server, so no page loads the code for it. */
export function qrPicture(text: string): QrPicture {
  const rows = encodeQR(text, 'raw', { border: 4 })
  const path = rows
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')))
    .join('')
  return { size: rows.length, path }
}
