import type { Page } from '@playwright/test'
import encodeQR from 'qr'

/** Gives the page a camera that shows a code of our choice. Call it before the page loads. */
export async function giveCamera(page: Page) {
  await page.addInitScript(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 480
    const pen = canvas.getContext('2d')!
    let rows: boolean[][] = []
    Object.assign(window, { showCode: (next: boolean[][]) => void (rows = next) })
    setInterval(() => {
      pen.fillStyle = 'white'
      pen.fillRect(0, 0, 640, 480)
      pen.fillStyle = 'black'
      const size = Math.floor(400 / (rows.length || 1))
      rows.forEach((row, y) =>
        row.forEach((dark, x) => dark && pen.fillRect(100 + x * size, 40 + y * size, size, size)),
      )
    }, 50)
    MediaDevices.prototype.getUserMedia = () => Promise.resolve(canvas.captureStream(20))
  })
}

export const showCode = (page: Page, text: string) =>
  page.evaluate(
    (rows) => (window as unknown as { showCode: (rows: boolean[][]) => void }).showCode(rows),
    text ? encodeQR(text, 'raw', { border: 4 }) : [],
  )
