// Social networks show no SVG, so every drawn cover also needs a PNG to share.
// Run this again when a cover is new or changed: node scripts/share-pictures.mjs
import { globSync, mkdirSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { chromium } from '@playwright/test'

mkdirSync('public/art/share', { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
for (const cover of globSync('public/art/covers/*.svg')) {
  const picture = readFileSync(cover).toString('base64')
  await page.setContent(
    `<img src="data:image/svg+xml;base64,${picture}" style="position:fixed;inset:0;width:100%;height:100%;object-fit:cover">`,
  )
  await page.screenshot({ path: `public/art/share/${basename(cover, '.svg')}.png` })
}
await browser.close()
