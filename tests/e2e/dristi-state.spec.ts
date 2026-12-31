import type { Page } from '@playwright/test'
import { makePerson, removePeople } from '../support/accounts'
import { makeFestival } from '../support/arenas'
import { expect, test } from '../support/browser'
import { removeMine } from '../support/registrations'
import { field, passesAxe, toast } from '../support/scores-pages'
import { openSession } from '../support/sessions'
import { sql } from '../support/sql'

test.afterAll(() => {
  removeMine()
  removePeople()
})

const edition = (festival: number) =>
  sql(`select edition, version from public.festival_settings where festival_id = ${festival}`)
const pick = (page: Page, name: RegExp) => page.getByRole('radio', { name }).check({ force: true })

test('@db the state of one festival never lands in another, and typing goes on after a save', async ({
  page,
}) => {
  const [first, second] = [makeFestival(), makeFestival()]
  await openSession(page.context(), await makePerson('maintainer'), true)
  await page.goto(`/dashboard/dristi?festival=${first}`)
  const box = page.getByRole('region', { name: 'What do visitors see?' })
  const save = box.getByRole('button', { name: 'Save and show it' })

  await field(page, 'Number').fill('8.1')
  await field(page, 'Number').press('Enter')
  await expect(toast(page, 'Saved')).toBeVisible()
  await expect(field(page, 'Number')).toBeFocused()
  await field(page, 'Number').fill('8.2')
  await save.click()
  await expect.poll(() => edition(first)).toBe('8.2|2')
  await expect(save).toBeFocused()

  // By a link of the page, as a person does: React then keeps what it can.
  await page.locator(`a[href$="festival=${second}"]`).filter({ visible: true }).first().click()
  await expect(page).toHaveURL(new RegExp(`festival=${second}$`))
  await expect(field(page, 'Number')).toHaveValue('')
  await field(page, 'Number').fill('9.1')
  await save.filter({ visible: true }).click()
  await expect.poll(() => edition(second)).toBe('9.1|1')
  expect(edition(first)).toBe('8.2|2')
})

test('@db each of the three states passes axe in both themes and fits a small phone', async ({
  page,
}) => {
  test.slow()
  await openSession(page.context(), await makePerson('maintainer'), true)
  const festival = makeFestival()
  const look = page.getByRole('region', { name: 'How it looks' })
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await page.goto(`/dashboard/dristi?festival=${festival}`)
    await expect(page.getByText('is a draft', { exact: false }).first()).toBeVisible()
    await page.getByLabel('A time I choose').check()
    await field(page, 'Day and time').fill('2020-01-02T10:00')
    await field(page, 'Words above the numbers').fill('Doors open in')
    await expect(page.getByText('This time has passed')).toBeVisible()
    await passesAxe(page, colorScheme)
    await field(page, 'Day and time').fill('2089-01-24T10:00')
    await page.getByLabel(/^Keep them secret/).check()
    await expect(look).toContainText('24 January 2089, 10:00')
    await expect(look).toContainText('No word about the events')
    await passesAxe(page, `${colorScheme}, counting`)

    await pick(page, /^Not sure yet/)
    await field(page, 'One sentence').fill('Ask us on Discord')
    await expect(look).toContainText('Ask us on Discord')
    await expect(look).toContainText('no countdown')
    await passesAxe(page, `${colorScheme}, not sure`)

    await pick(page, /^Dristi is on/)
    await field(page, 'Words at the top').fill('Come in')
    await expect(look).toContainText('Come in')
    await passesAxe(page, `${colorScheme}, on`)
  }
})

test('@db the old address of the page leads to the new one', async ({ page }) => {
  await openSession(page.context(), await makePerson('maintainer'), true)
  await page.goto('/dashboard/leaderboards')
  await expect(page).toHaveURL('/dashboard/dristi')
  await expect(page.getByRole('heading', { level: 1, name: 'Dristi' })).toBeVisible()
})
