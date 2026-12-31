import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { address, makeEvent, makePlace, removeMine } from '../support/registrations'
import { openSession } from '../support/sessions'
import { sql } from '../support/sql'

test.afterAll(() => {
  removeMine()
  removePeople()
})

const toast = (page: Page, words: string) => page.getByRole('status').filter({ hasText: words })
const row = (page: Page, name: string) => page.getByRole('row').filter({ hasText: name })
const field = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true }).filter({ visible: true })

async function openAsMaintainer(page: Page, path: string) {
  const person = await makePerson('maintainer')
  await openSession(page.context(), person, true)
  await page.goto(path)
  return person
}

test('@db people: search, add, remove, and the next one gets the seat', async ({ page }) => {
  const { id } = makeEvent({ seats: 2, waitingList: true })
  makePlace(id, { name: 'Asha Example' })
  makePlace(id, { name: 'सीता उदाहरण' })
  makePlace(id, { name: 'Waiting Example', state: 'waiting' })
  await openAsMaintainer(page, `/dashboard/events/${id}/details`)
  await page.getByRole('link', { name: 'People', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Coming, 2 people' })).toBeVisible()
  await expect(row(page, 'Waiting Example')).toContainText('Next in line')

  await page.getByRole('searchbox').fill('सीता')
  await expect(row(page, 'Asha Example')).toHaveCount(0)
  await expect(row(page, 'सीता उदाहरण')).toBeVisible()
  await page.getByRole('searchbox').fill('nobody at all')
  await expect(page.getByText('Nobody on this list matches.')).toBeVisible()
  await page.getByRole('button', { name: 'Clear the search' }).click()

  await page.getByRole('button', { name: 'Remove Asha Example' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click()
  await expect(toast(page, 'Removed from the list')).toBeVisible()
  await expect(row(page, 'Asha Example')).toContainText('Cancelled')
  await expect(page.getByRole('button', { name: 'Remove सीता उदाहरण' })).toBeFocused()
  await expect(row(page, 'Waiting Example')).toContainText('Coming')

  await page.getByRole('button', { name: 'Add a person' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name').fill('Late Example')
  await dialog.getByLabel('Email').fill(address())
  await dialog.getByRole('button', { name: 'Add' }).click()
  await expect(dialog.getByText('All seats are taken.')).toBeVisible()
  sql(`update public.events set seat_limit = 3 where id = ${id}`)
  await dialog.getByRole('button', { name: 'Add' }).click()
  await expect(dialog).toBeHidden()
  await expect(row(page, 'Late Example')).toContainText('Coming')
  await expect(page.getByText('3 of 3')).toBeVisible()
})

test('@db the list is downloaded only with the own password, from both pages', async ({ page }) => {
  const { id, slug } = makeEvent()
  makePlace(id, { name: '+977 Example' })
  const { password } = await openAsMaintainer(page, '/dashboard')
  for (const path of [`/dashboard/registrations?event=${slug}`, `/dashboard/events/${id}`]) {
    await page.goto(path)
    await page.getByRole('button', { name: 'Download list' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Your own password').fill('a wrong password')
    await dialog.getByRole('button', { name: 'Download' }).click()
    await expect(dialog.getByText('This is not your password.')).toBeVisible()
    await dialog.getByLabel('Your own password').fill(password)
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: 'Download' }).click(),
    ])
    expect(file.suggestedFilename()).toContain(`${slug}-people-`)
    expect(readFileSync(await file.path(), 'utf8')).toContain(`"'+977 Example"`)
    await expect(dialog).toBeHidden()
  }
})

test('@db an old event opens by its link, and a wrong link opens no other event', async ({
  page,
}) => {
  const long = (days: number) => ({
    set: {
      starts_at: `now() - interval '${days} days'`,
      ends_at: `now() - interval '${days - 1} days'`,
    },
  })
  const { id, slug } = makeEvent(long(900))
  makePlace(id, { name: 'Long Ago Example' })
  for (let count = 0; count < 5; count++) makeEvent(long(800))
  await openAsMaintainer(page, `/dashboard/registrations?event=${slug}`)
  await expect(row(page, 'Long Ago Example')).toBeVisible()
  await expect(row(page, 'Long Ago Example')).not.toContainText('Did not come')
  await page.goto('/dashboard/registrations?event=never-made')
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Registrations')
})

test('@db a new place asks first, then tells everybody', async ({ page }) => {
  const { id } = makeEvent()
  makePlace(id)
  await openAsMaintainer(page, `/dashboard/events/${id}/details`)
  const told = () =>
    sql(`select count(*) from private.jobs j join public.registrations g
      on j.payload ->> 'registration' = g.id::text
      where g.event_id = ${id} and j.kind = 'email.event_changed'`)
  const save = page.getByRole('button', { name: 'Save', exact: true }).first()
  const dialog = page.getByRole('dialog', { name: 'Tell people about the change?' })
  await field(page, 'Place').fill('Library')
  await save.click()
  await dialog.getByRole('button', { name: 'Not now' }).click()
  await expect(dialog).toBeHidden()
  expect(told()).toBe('0')
  await field(page, 'Place').fill('Main hall')
  await save.click()
  await dialog.getByRole('button', { name: 'Send the email' }).click()
  await expect(toast(page, '1 email is on the way')).toBeVisible()
  expect(told()).toBe('1')

  // Changed while it was hidden: nobody was asked, so the Emails page offers it.
  sql(`update public.events set state = 'draft' where id = ${id}`)
  await page.goto(`/dashboard/events/${id}/emails`)
  const later = page.getByRole('button', { name: 'Tell people about a change' })
  await expect(page.getByRole('heading', { name: 'Sent for you' })).toBeVisible()
  await expect(later).toHaveCount(0)
  sql(`update public.events set place = 'Garden' where id = ${id}`)
  sql(`update public.events set state = 'published' where id = ${id}`)
  await page.reload()
  for (const words of ['1 email is on the way', 'Everybody got this email already']) {
    await later.click()
    await expect(dialog).toContainText('1 person gets an email')
    await dialog.getByRole('button', { name: 'Send the email' }).click()
    await expect(toast(page, words)).toBeVisible()
  }
  expect(told()).toBe('2')
})

test('@db writing to people shows who gets it, and what became of it', async ({ page }) => {
  const { id } = makeEvent()
  const gone = makePlace(id, { name: 'Came Back Example' })
  makePlace(id)
  sql(`insert into private.email_messages (message_key, kind, address, content_hash, state)
    values ('seat/${gone.publicId}/1', 'seat', '${gone.email}', 'x', 'bounced')`)
  await openAsMaintainer(page, `/dashboard/events/${id}/emails`)
  await expect(page.getByRole('region', { name: 'Did not arrive' })).toContainText(
    'Came Back Example',
  )
  await page.getByRole('button', { name: 'Send to 2 people' }).click()
  await expect(field(page, 'Subject')).toHaveAttribute('aria-invalid', 'true')
  await field(page, 'Subject').fill('Bring a charger')
  await field(page, 'Message').fill('The lab has few sockets.')
  await field(page, 'Subject').press('Enter')
  const question = page.getByRole('dialog', { name: 'Send to 2 people?' })
  await question.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(toast(page, '2 emails are on the way')).toBeVisible()
  const wrote = page.getByRole('region', { name: 'What you wrote' })
  await expect(wrote).toContainText('Bring a charger')
  await expect(wrote).toContainText(/2 (on the way|sent)/)
  await expect(field(page, 'Subject')).toHaveValue('')
})

test('@db these pages are closed for a writer, usable by everyone, and fit at 320 px', async ({
  page,
  browser,
}) => {
  test.slow()
  const { id, slug } = makeEvent({ seats: 2 })
  makePlace(id, { name: 'Asha Example' })
  makePlace(id, { name: 'A Person With A Very Long Example Name' })
  const paths = [
    `/dashboard/events/${id}`,
    `/dashboard/events/${id}/emails`,
    `/dashboard/registrations?event=${slug}`,
  ]
  const other = await (await browser.newContext()).newPage()
  await openSession(other.context(), await makePerson('writer'))
  await openSession(page.context(), await makePerson('maintainer'), true)
  for (const path of paths) {
    await other.goto(path)
    await expect(other.getByRole('heading', { name: 'Not part of your role' })).toBeVisible()
    expect(await other.content()).not.toContain('Asha Example')
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      expect((await new AxeBuilder({ page }).analyze()).violations, path).toEqual([])
    }
    const size = page.viewportSize()!
    await page.setViewportSize({ width: 320, height: 700 })
    await page.addStyleTag({ content: 'html { font-size: 200% }' })
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(over, path).toBeLessThanOrEqual(0)
    await page.setViewportSize(size)
  }
  await other.context().close()
})
