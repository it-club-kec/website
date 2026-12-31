import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect } from './browser'

// Next keeps the page before this one, hidden, for the way back.
export const field = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true }).filter({ visible: true })

export const toast = (page: Page, words: string | RegExp) =>
  page.getByRole('status').filter({ hasText: words })

export async function passesAxe(page: Page, name: string) {
  await page.waitForFunction(() => document.getAnimations().length === 0)
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations, name).toEqual([])
}

/** Light and dark without a mistake for axe, and nothing too wide at 320 px with text twice as large. */
export async function everyoneCanUse(page: Page, addresses: string[]) {
  for (const address of addresses) {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await page.goto(address)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await passesAxe(page, `${address} ${colorScheme}`)
    }
    const size = page.viewportSize()!
    await page.setViewportSize({ width: 320, height: 700 })
    await page.addStyleTag({ content: 'html { font-size: 200% }' })
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(over, `${address} is too wide`).toBeLessThanOrEqual(0)
    await page.setViewportSize(size)
  }
}
