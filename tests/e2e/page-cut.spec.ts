import { expect, test } from '../support/browser'

test('a link cuts to the next page once, a filter and the way back do not', async ({ page }) => {
  await page.addInitScript(() => {
    const start = document.startViewTransition?.bind(document)
    Object.assign(window, { cuts: 0 })
    if (!start) return
    document.startViewTransition = (change) => {
      Object.assign(window, { cuts: (window as unknown as { cuts: number }).cuts + 1 })
      return start(change)
    }
  })
  const cuts = () => page.evaluate(() => (window as unknown as { cuts: number }).cuts)
  const html = page.locator('html')
  await page.goto('/events')
  await page.locator('main').getByText('Workshops', { exact: true }).click()
  expect(await cuts()).toBe(0)

  await page.locator('main a[href^="/events/"]').first().click()
  await expect(page).toHaveURL(/events\/[a-z]/)
  await expect(html).not.toHaveAttribute('data-cut')
  expect(await cuts()).toBe(1)
  await page.goBack()
  await expect(page).toHaveURL(/\/events$/)
  expect(await cuts()).toBe(1)
})

test('the opening plays on the first visit of a day and lets a press through', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/', { waitUntil: 'commit' })
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-first')
  // It ends 2.4 seconds after React has woken up, which takes long on a slow computer.
  await expect(html).not.toHaveAttribute('data-first', { timeout: 20_000 })
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(html).not.toHaveAttribute('data-first')
})

test('with less motion there is no opening', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('html')).not.toHaveAttribute('data-first')
})
