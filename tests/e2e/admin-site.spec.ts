import type { Browser, Page } from '@playwright/test'
import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { openSession } from '../support/sessions'
import { borrowSettings } from '../support/settings'
import { sql, tag } from '../support/sql'

const run = tag()
test.afterAll(() => {
  sql(`delete from public.pages where slug like '%-${run}';
    delete from public.redirects where from_path like '%-${run}'`)
  removePeople()
})

const seen = { visible: true } as const
const button = (page: Page, name: string) =>
  page.getByRole('main').getByRole('button', { name, exact: true }).filter(seen)
const field = (page: Page, name: string) =>
  page.getByRole('textbox', { name, exact: true }).filter(seen)
const footer = (page: Page) => page.getByRole('contentinfo')

async function asAdmin(browser: Browser, path: string) {
  const context = await browser.newContext()
  await openSession(context, await makePerson('admin'), true)
  const page = await context.newPage()
  await page.goto(path)
  return page
}

test('@db a page goes on the site and into the footer, and its old link goes on working', async ({
  browser,
}) => {
  const page = await asAdmin(browser, '/dashboard/pages')
  await page.getByRole('link', { name: 'New page' }).filter(seen).first().click()
  await field(page, 'Title').fill(`Lab rules ${run}`)
  await expect(field(page, 'Address')).toHaveValue(`lab-rules-${run}`)
  await button(page, 'Publish').click()
  await expect(page.getByText('Write some text first.')).toBeVisible()
  await field(page, 'Text').click()
  await page.keyboard.type('## Clean your desk')
  await page.getByLabel('Show a link in the footer').check({ force: true })
  await button(page, 'Publish').click()
  await expect(page.getByText('Published. It is on the site now.')).toBeVisible()
  await expect(page).toHaveURL(/\/dashboard\/pages\/\d+$/)

  const visitor = await (await browser.newContext()).newPage()
  const link = footer(visitor).getByRole('link', { name: `Lab rules ${run}` })
  await expect(async () => {
    await visitor.goto('/about')
    await expect(link).toBeVisible({ timeout: 500 })
  }).toPass()
  await link.click()
  await expect(visitor.getByRole('heading', { name: 'Clean your desk' })).toBeVisible()

  await field(page, 'Address').fill(`desk-rules-${run}`)
  await button(page, 'Save').click()
  await expect(page.getByText('Saved. It is on the site now.')).toBeVisible()
  await expect(async () => {
    await visitor.goto(`/lab-rules-${run}`)
    await expect(visitor).toHaveURL(`/desk-rules-${run}`, { timeout: 500 })
  }).toPass()

  await button(page, 'More for this page').click()
  await page.getByRole('menuitem', { name: 'Move to trash' }).click()
  await expect(page).toHaveURL(/\/dashboard\/pages$/)
  await expect(page.getByRole('listitem').filter({ hasText: `Lab rules ${run}` })).toHaveCount(0)
  await expect(async () => {
    expect((await visitor.request.get(`/desk-rules-${run}`)).status()).toBe(404)
  }).toPass()
})

test('@db an old address is added and removed, and the focus stays in the list', async ({
  browser,
}) => {
  const page = await asAdmin(browser, '/dashboard/pages/addresses')
  await field(page, 'This address').fill(`/wifi-${run}`)
  await field(page, 'Leads to').fill('https://example.test')
  await button(page, 'Add').click()
  await expect(page.getByText('Start with /. It has to be a page of this site.')).toBeVisible()
  await field(page, 'Leads to').fill('/contact')
  await button(page, 'Add').click()
  const line = page.getByRole('listitem').filter({ hasText: `/wifi-${run}` })
  await expect(line).toContainText('Leads to /contact')
  const visitor = await (await browser.newContext()).newPage()
  await expect(async () => {
    await visitor.goto(`/wifi-${run}`)
    await expect(visitor).toHaveURL('/contact', { timeout: 500 })
  }).toPass()

  await button(page, `Remove /wifi-${run}`).focus()
  await page.keyboard.press('Enter')
  await expect(line).toHaveCount(0)
  await expect(page.locator('body')).not.toBeFocused()
})

test('@db the links of the club, and the switch for the forms', async ({ browser }) => {
  const putBack = await borrowSettings()
  try {
    const page = await asAdmin(browser, '/dashboard/pages/links')
    const visitor = await (await browser.newContext()).newPage()
    await field(page, 'YouTube').fill('https://evil.example/made-up')
    await button(page, 'Save links').click()
    await expect(page.getByText('Write it like youtube.com/@name.')).toBeVisible()
    await field(page, 'YouTube').fill('youtube.com/@made-up?si=abc')
    await field(page, 'Place').fill(`Room ${run}`)
    await button(page, 'Save links').click()
    await expect(page.getByText('Saved. It is on the site now.')).toBeVisible()
    await expect(async () => {
      await visitor.goto('/contact')
      await expect(visitor.getByText(`Room ${run}`)).toBeVisible({ timeout: 500 })
      await expect(footer(visitor).getByRole('link', { name: 'YouTube' })).toHaveAttribute(
        'href',
        'https://www.youtube.com/@made-up',
      )
    }).toPass()

    const forms = page.getByRole('switch', { name: 'Public forms' })
    await forms.focus()
    await page.keyboard.press('Space')
    await expect(page.getByText('Public forms: off')).toBeVisible()
    await expect(forms).not.toBeChecked()
    await expect(async () => {
      await visitor.goto('/contact')
      await expect(visitor.getByText('This form is switched off for now')).toBeVisible({
        timeout: 500,
      })
    }).toPass()
    await expect(visitor.getByRole('button', { name: 'Send message' })).toHaveCount(0)
    await button(page, 'Undo')
      .or(page.getByRole('button', { name: 'Undo' }))
      .first()
      .click()
    await expect(forms).toBeChecked()
  } finally {
    putBack()
  }
})
