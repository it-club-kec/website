import { createHmac, randomUUID } from 'node:crypto'
import { loadEnvFile } from 'node:process'
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { makeEvent, makePlace, removeMine } from '../support/registrations'
import { openSession } from '../support/sessions'
import { sql } from '../support/sql'

test.afterAll(() => {
  removeMine()
  removePeople()
})

const over = { starts_at: `now() - interval '3 hours'`, ends_at: `now() - interval '1 hour'` }
function makeVisit(people: number) {
  loadEnvFile('.env.local')
  const { id } = makeEvent({ set: over })
  const links = Array.from({ length: people }, () => {
    const place = makePlace(id)
    sql(`insert into public.check_ins (registration_id, scan_id, scanned_at)
      values (${place.id}, '${randomUUID()}', now())`)
    const code = createHmac('sha256', process.env.LINK_SECRET ?? '')
      .update(`feedback\n${place.publicId}\n1`)
      .digest('base64url')
    return `/feedback#id=${place.publicId}&version=1&code=${code}`
  })
  return { id, links }
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)
async function expectNoProblems(page: Page) {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }
}

test('@db a visitor answers once, by keyboard, and the address tells nobody the code', async ({
  page,
}) => {
  const { links } = makeVisit(1)
  const asked: string[] = []
  page.on('request', (request) => asked.push(request.url()))
  await page.goto(links[0]!)
  await expect(page.getByText('Made up event')).toBeVisible()
  await button(page, 'Send').click()
  await expect(page.getByText('Choose one.')).toBeVisible()
  await expectNoProblems(page)
  await page.getByRole('radio', { name: 'Loved it' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('radio', { name: 'Good' })).toBeChecked()
  await page.getByLabel('What did you like?').fill('The part with the lights')
  await button(page, 'Send').click()
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeFocused()
  expect(asked.join(' ')).not.toContain(links[0]!.split('code=')[1])

  await page.reload()
  await page.getByText('Good', { exact: true }).click()
  await button(page, 'Send').click()
  await expect(page.getByRole('heading', { name: 'You answered before' })).toBeFocused()
})

test('@db the page fits at 320 px and with large text, and a broken link says so', async ({
  page,
}) => {
  const { links } = makeVisit(1)
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto(links[0]!)
  await expect(button(page, 'Send')).toBeVisible()
  expect(await fits(page)).toBe(true)
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'))
  expect(await fits(page)).toBe(true)
  await page.goto('about:blank')
  await page.goto('/feedback')
  await expect(page.getByRole('heading', { name: 'We cannot open this form' })).toBeVisible()
  await expect(page.getByText('This link is not complete.')).toBeVisible()
})

test('@db the team changes the questions, asks, and sees five answers together', async ({
  page,
  browser,
}) => {
  test.slow()
  const { id, links } = makeVisit(5)
  await openSession(page.context(), await makePerson('maintainer'), true)
  await page.goto(`/dashboard/events/${id}/feedback`)
  await expect(page.getByRole('heading', { name: '0 of 5 people answered' })).toBeVisible()
  await page.getByLabel('Question 1').fill('What was fun?')
  await button(page, 'Save').click()
  await expect(page.getByRole('status').filter({ hasText: 'Questions saved' })).toBeVisible()
  await button(page, 'Ask how it was').click()
  await button(page, 'Send the email').click()
  await expect(
    page.getByRole('status').filter({ hasText: '5 emails are on the way' }),
  ).toBeVisible()
  await expect(button(page, 'Ask people who were added')).toBeVisible()

  const visitor = await (await browser.newContext()).newPage()
  for (const [n, link] of links.entries()) {
    if (n === 4) {
      await page.reload()
      await expect(page.getByRole('heading', { name: '4 of 5 people answered' })).toBeVisible()
      await expect(page.getByText(/Answers show in full groups of 5/)).toBeVisible()
      await expect(page.getByText('Words 0')).toBeHidden()
      await expect(button(page, 'Download')).toBeHidden()
    }
    // A new page each time, like a new person.
    await visitor.goto('about:blank')
    await visitor.goto(link)
    await visitor.getByText(n < 3 ? 'Loved it' : 'Okay', { exact: true }).click()
    await visitor.getByLabel('What was fun?').fill(`Words ${n}`)
    await button(visitor, 'Send').click()
    await expect(visitor.getByRole('heading', { name: 'Thank you' })).toBeVisible()
  }
  await visitor.context().close()
  await page.reload()
  await expect(page.getByRole('heading', { name: '5 of 5 people answered' })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'Loved it' })).toContainText('3')
  await expect(page.getByText('Words 4')).toBeVisible()
  await expect(page.getByLabel('Question 1')).toBeHidden()
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    button(page, 'Download').click(),
  ])
  expect(file.suggestedFilename()).toMatch(/feedback-.*\.csv$/)
  await expectNoProblems(page)
  await page.setViewportSize({ width: 320, height: 640 })
  expect(await fits(page)).toBe(true)

  await openSession(page.context(), await makePerson('writer'))
  await page.goto(`/dashboard/events/${id}/feedback`)
  await expect(page.locator('h1')).toBeVisible()
  await expect(page.getByText('Words 4')).toBeHidden()
})
