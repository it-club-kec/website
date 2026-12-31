import type { Browser, Page } from '@playwright/test'
import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { openSession } from '../support/sessions'
import { borrowSettings } from '../support/settings'
import { sql, tag } from '../support/sql'

const run = tag()
test.afterAll(() => {
  sql(`delete from public.notices where title like '%-${run}'`)
  removePeople()
})

const seen = { visible: true } as const
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name }).filter(seen)
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true }).filter(seen)

async function asAdmin(browser: Browser, path: string) {
  const context = await browser.newContext()
  await openSession(context, await makePerson('admin'), true)
  const page = await context.newPage()
  await page.goto(path)
  return page
}

test('@db write a notice, turn it on, and undo a mistake', async ({ browser }) => {
  const title = `Labs are open -${run}`
  const page = await asAdmin(browser, '/dashboard/notices')
  await page.getByRole('link', { name: 'New notice' }).first().click()
  await field(page, 'Title').fill(title)
  await field(page, 'Message').fill('Come in on Friday.')
  await field(page, 'Button').fill('See events')
  await expect(page.getByRole('region', { name: 'Preview' })).toContainText('Come in on Friday.')
  await field(page, 'Until').fill('2090-01-01T10:00')
  await button(page, 'Turn on').click()
  await expect(page.getByText('Say where the button leads.')).toBeVisible()
  await expect(field(page, 'Opens')).toBeFocused()
  await field(page, 'Opens').fill('/events')
  await button(page, 'Turn on').click()
  await expect(page.getByText('It is on Home now')).toBeVisible()
  await expect(page).toHaveURL(/\/dashboard\/notices\/\d+$/)

  // The one with the newest start opens. A second one waits for the next visit.
  const visitor = await (await browser.newContext()).newPage()
  const notice = visitor.getByRole('dialog', { name: title })
  await expect(async () => {
    await visitor.goto('/')
    await expect(notice).toBeVisible({ timeout: 1500 })
  }).toPass()
  await expect(notice.getByRole('link', { name: 'See events' })).toBeVisible()
  await visitor.keyboard.press('Escape')
  await expect(notice).toBeHidden()
  await visitor.reload()
  await expect(notice).toBeHidden()

  await button(page, 'More for this notice').click()
  await page.getByRole('menuitem', { name: 'Move to trash' }).click()
  await expect(page).toHaveURL(/\/dashboard\/notices$/)
  const line = page.getByRole('listitem').filter({ hasText: title })
  await expect(line).toHaveCount(0)
  await button(page, 'Undo').click()
  await expect(line).toContainText('Draft')
  await expect(async () => {
    expect(await (await visitor.request.get('/')).text()).not.toContain(title)
  }).toPass()
})

test('@db the strip on Home: our words, two admins at once, and off', async ({ browser }) => {
  const putBack = await borrowSettings()
  try {
    sql(`update public.home_strip set shown = true, message = null, button_label = null, link = null,
      label = null, starts_at = null, ends_at = null`)
    const page = await asAdmin(browser, '/dashboard/notices/strip')
    const other = await asAdmin(browser, '/dashboard/notices/strip')
    const visitor = await (await browser.newContext()).newPage()
    const words = `Photos are up ${run}`

    await expect(page.getByLabel('The next event, by itself')).toBeChecked()
    await page.getByLabel('My own message').check({ force: true })
    await button(page, 'Save').click()
    await expect(page.getByText('Fill this in.')).toBeVisible()
    await field(page, 'Message').fill(words)
    await button(page, 'Save').click()
    await expect(page.getByText('Saved. Home shows it now.')).toBeVisible()
    await expect(async () => {
      await visitor.goto('/')
      await expect(visitor.getByText(words).filter(seen)).toBeVisible({ timeout: 500 })
    }).toPass()

    await other.getByLabel('It says').fill('Quiet weeks.')
    await button(other, 'Save').click()
    await expect(other.getByText('Somebody else saved this while you were writing')).toBeVisible()
    await expect(field(other, 'Message')).toHaveValue(words)
    await expect(other.getByLabel('It says')).toHaveValue('Quiet weeks.')

    await other.getByLabel('No words, only a plain line').check({ force: true })
    await expect(other.getByText('Home shows only this line', { exact: false })).toBeVisible()
    await button(other, 'Save').click()
    await expect(other.getByText('Saved. Home shows a plain line now.')).toBeVisible()
    await expect(async () => {
      await visitor.goto('/')
      await expect(visitor.getByRole('heading', { name: 'Coming up' })).toBeVisible()
      await expect(visitor.getByText(words)).toHaveCount(0, { timeout: 500 })
      await expect(visitor.locator('[data-floor]')).toBeVisible({ timeout: 500 })
    }).toPass()
  } finally {
    putBack()
  }
})
