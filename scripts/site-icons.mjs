// The icon in the browser tab, in search results and on a phone. Run again when the logo changes:
// node scripts/site-icons.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const icon = readFileSync('src/app/icon.svg', 'utf8')
const browser = await chromium.launch()
const page = await browser.newPage()
async function draw(size, isTab = false) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(
    `<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>${icon}`,
  )
  // Next reads only an .ico with see-through pixels, so the tab icon has cut corners.
  if (isTab) await page.addStyleTag({ content: 'svg{border-radius:2px}' })
  return page.screenshot({ omitBackground: isTab })
}

writeFileSync('src/app/apple-icon.png', await draw(180))
writeFileSync('public/art/logo.png', await draw(512))

// An .ico file is a short table in front of the PNG.
const size = 48
const png = await draw(size, true)
const table = Buffer.alloc(22)
table.writeUInt16LE(1, 2)
table.writeUInt16LE(1, 4)
table.writeUInt8(size, 6)
table.writeUInt8(size, 7)
table.writeUInt16LE(1, 10)
table.writeUInt16LE(32, 12)
table.writeUInt32LE(png.length, 14)
table.writeUInt32LE(table.length, 18)
writeFileSync('src/app/favicon.ico', Buffer.concat([table, png]))
await browser.close()
