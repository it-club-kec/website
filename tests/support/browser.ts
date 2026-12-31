import { test as base, expect, type Locator } from '@playwright/test'

/** Home opens the notices of the database, with the ids 1 and up. This counts them as already seen. */
function countNoticesAsSeen() {
  const read = Storage.prototype.getItem
  Storage.prototype.getItem = function (key) {
    return /^notice-[1-9]/.test(key) ? 'seen' : read.call(this, key)
  }
}

/** Before React has woken up a part of the page, a press on it does nothing. Slow computers need a moment. */
export const awake = (part: Locator) =>
  expect
    .poll(() => part.evaluate((one) => Object.keys(one).some((key) => key.startsWith('__react'))))
    .toBe(true)

/** Any console error or crash on a page fails its test. */
export const test = base.extend<{ consoleGuard: void; noNotices: void }>({
  noNotices: [
    async ({ page }, use) => {
      await page.addInitScript(countNoticesAsSeen)
      await use()
    },
    { auto: true },
  ],
  consoleGuard: [
    async ({ page }, use) => {
      const problems: string[] = []
      let status = 200
      page.on('response', (response) => {
        if (response.request().isNavigationRequest()) status = response.status()
      })
      page.on('pageerror', (error) => {
        // Next stops a part of a 404 page on purpose, and React mentions it when the visitor leaves.
        const leftMissingPage = status === 404 && error.message.includes('React error #419')
        if (!leftMissingPage) problems.push(error.message)
      })
      page.on('console', (message) => {
        const missingPage = /status of 40[14]/.test(message.text())
        if (message.type() === 'error' && !missingPage) problems.push(message.text())
      })
      await use()
      expect(problems, 'console errors').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
