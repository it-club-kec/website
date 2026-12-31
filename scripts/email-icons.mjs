// Emails show no SVG, so the icons that they use also need a PNG. The list is in src/lib/email/icons.ts.
//   node scripts/email-icons.mjs
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { emailIcons, iconLooks } from '../src/lib/email/icons.ts'

const { primitives, theme } = JSON.parse(readFileSync('src/styles/figma-variables.json', 'utf8'))
const color = (token) => primitives.values[theme.values[token][0].slice(1, -1)][0]
const quietInk = primitives.values['neutral/500'][0]
const [ink, brand] = [color('fg/on-brand'), color('bg/brand')]
const icons = readFileSync('public/icons.svg', 'utf8')

const folder = 'public/email/icons'
rmSync(folder, { recursive: true, force: true })
mkdirSync(folder, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage()
for (const look of iconLooks) {
  const isTile = look === 'tile'
  const size = isTile ? 112 : 48
  await page.setViewportSize({ width: size, height: size })
  for (const name of emailIcons) {
    const shape = new RegExp(`<symbol id="${name}" viewBox="([^"]+)">(.*?)</symbol>`, 's').exec(
      icons,
    )
    if (!shape) throw new Error(`No icon ${name}`)
    await page.setContent(
      `<body style="margin:0;display:grid;place-items:center;height:100vh;background:${isTile ? brand : 'transparent'}">
<svg viewBox="${shape[1]}" width="${isTile ? 56 : 48}" height="${isTile ? 56 : 48}" fill="${look === 'quiet' ? quietInk : ink}">${shape[2]}</svg>`,
    )
    await page.screenshot({ path: `${folder}/${name}-${look}.png`, omitBackground: true })
  }
}
await browser.close()
