import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { createHmac, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { loadEnvFile } from 'node:process'
import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { address, makeEvent, removeMine } from '../support/registrations'
import { openSession } from '../support/sessions'
import { sql, tag } from '../support/sql'

test.afterAll(() => {
  removeMine()
  removePeople()
})

const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const contact = (email: string) => {
  const row = sql(`select row_to_json(c) from private.contacts c where email = '${email}'`)
  return row ? JSON.parse(row) : null
}
const forget = (person: string) =>
  sql(`delete from private.contacts_left where person = '${person}'`)

async function keeper() {
  const person = await makePerson('maintainer')
  sql(`update public.staff_accounts set rights = '{contacts}' where user_id = '${person.id}'`)
  return person
}

/** The page fits a small phone, and is readable for everybody in light and dark. */
async function looksRight(page: Page, name: string) {
  const size = page.viewportSize()!
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    // A dialog that is still fading in has paler words than it will have.
    await page.waitForFunction(() =>
      document.getAnimations().every(({ playState }) => playState !== 'running'),
    )
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations, `${name}, ${colorScheme}`).toEqual([])
    if (process.env.PICTURES) {
      const path = `${process.env.PICTURES}/${name}-${size.width}-${colorScheme}.png`
      await page.screenshot({ path, fullPage: true })
    }
  }
  await page.setViewportSize({ width: 320, height: 640 })
  const wider = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  await expect.poll(wider, name).toBeLessThanOrEqual(0)
  await page.setViewportSize(size)
  await page.emulateMedia({ colorScheme: 'light' })
}

test('@db from a list to an invitation, and out again with one press', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000)
  const [first, second, third] = [address(), address(), address()]
  const name = `Test ${tag()}`
  const event = makeEvent({ set: { kind: `'hackathon'` } })
  await openSession(context, await keeper(), true)

  await page.goto('/dashboard/contacts')
  await page.getByRole('link', { name: 'Import a list' }).click()
  await expect(heading(page, 'Import a list')).toBeVisible()
  const list = [
    'Full name,Email address,Phone,Semester,College',
    `${name},${first},9800000001,Semester 3,KEC`,
    `Second Person,${second},,Grade 12,Made up school`,
    `Third Person,,,,`,
  ].join('\n')
  await page.getByLabel('Choose a CSV file').setInputFiles({
    name: 'people.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(list),
  })
  await expect(page.getByText('people.csv')).toBeVisible()
  await expect(page.getByLabel('Phone numbers are in')).toHaveValue('2')
  await expect(page.getByText('1 row needs a look')).toBeVisible()
  await expect(button(page, 'Add 3 people')).toBeDisabled()
  await looksRight(page, 'import')
  await page.getByLabel('Email in row 4').fill(third)
  await button(page, 'Add 3 people').click()
  await expect(page.getByText('Only add people who said yes.')).toBeVisible()
  expect(contact(first)).toBeNull()
  await page.getByLabel('These people agreed to hear from the club').check()
  await button(page, 'Add 3 people').click()
  await expect(page.getByText('3 people added')).toBeVisible()
  expect(contact(first)).toMatchObject({ class: 'Semester 3', college: 'KEC', source: 'import' })

  await page.goto('/dashboard/contacts?show=kec')
  await page.getByRole('searchbox').fill(name)
  await page.getByRole('searchbox').press('Enter')
  await expect(page.getByText(`1 found for “${name}”`)).toBeVisible()
  await expect(page).toHaveURL(/show=kec$/)
  await expect(page.getByRole('row')).toHaveCount(2)
  await looksRight(page, 'list')
  await page.getByRole('link', { name }).click()
  await expect(heading(page, name)).toBeVisible()
  await page.getByText('Hackathons', { exact: true }).click()
  await button(page, 'Save').click()
  await expect(page.getByText('Saved')).toBeVisible()
  expect(contact(first).interests).toEqual(['hackathons'])
  await expect(heading(page, 'Details')).toBeFocused()
  await looksRight(page, 'person')

  await page.goto('/dashboard/contacts/invite')
  await page.getByLabel('Event', { exact: true }).selectOption(String(event.id))
  await expect(page.getByLabel('Who gets it')).toHaveValue('hackathons')
  await page.getByLabel('Your words').fill('Two days, one idea.')
  await page.getByLabel('Subject').fill('Come and build')
  await looksRight(page, 'invite')
  await page.getByLabel('Subject').press('Enter')
  const dialog = page.getByRole('dialog', { name: /^Send to \d+ / })
  await expect(dialog).toBeVisible()
  const letters = () =>
    sql(`select count(*) from private.contact_letters where event_id = ${event.id}`)
  expect(letters()).toBe('0')
  // Another test can add somebody at this moment. Then the site asks again, with the new number.
  await expect(async () => {
    if (!(await dialog.isVisible())) await page.getByLabel('Subject').press('Enter')
    await dialog.getByRole('button', { name: 'Send', exact: true }).click()
    const isSent = page.getByText(/ on the way$/)
    await expect(isSent.or(page.getByText('The list changed'))).toBeVisible()
    await expect(isSent).toBeVisible({ timeout: 1000 })
  }).toPass({ timeout: 30_000 })
  expect(letters()).toBe('1')
  await expect(heading(page, 'Your invitation')).toBeFocused()

  if (existsSync('.env.local')) loadEnvFile('.env.local')
  const { person } = contact(second)
  const code = createHmac('sha256', process.env.LINK_SECRET ?? '')
    .update(`leave-contacts\n${person}\n1`)
    .digest('base64url')
  await context.clearCookies()
  await page.goto(`/news/leave#id=${person}&version=1&code=${code}`)
  await looksRight(page, 'leave')
  expect(contact(second)).not.toBeNull()
  await button(page, 'Leave the list').click()
  await expect(heading(page, 'You left the list')).toBeVisible()
  expect(contact(second)).toBeNull()
  forget(person)
})

test('@db by hand: added once, and deleted for good', async ({ page, context }) => {
  const email = address()
  await openSession(context, await keeper(), true)
  await page.goto('/dashboard/contacts')
  await button(page, 'Add a person').click()
  const dialog = page.getByRole('dialog', { name: 'Add a person' })
  await dialog.getByLabel('Name', { exact: true }).fill('Test Person')
  await dialog.getByLabel('Email').fill(email)
  await dialog.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(dialog.getByText('Tick this box to go on.')).toBeVisible()
  await dialog.getByLabel('This person agreed to hear from the club').check()
  await looksRight(page, 'add')
  await dialog.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByText('Added to the list')).toBeVisible()

  const { id, person } = contact(email)
  await page.goto(`/dashboard/contacts/${id}`)
  await button(page, 'Delete').click()
  const question = page.getByRole('dialog', { name: 'Delete Test Person?' })
  await question.getByLabel('They asked for it').check()
  await looksRight(page, 'delete')
  await question.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page).toHaveURL(/\/dashboard\/contacts$/)
  expect(contact(email)).toBeNull()
  expect(sql(`select count(*) from private.contacts_left where person = '${person}'`)).toBe('1')
  forget(person)
})

// The tools of the tests want to run scripts in the email too, and the browser says that it stops them.
const testWithErrors = test.extend({ consoleGuard: async ({}, provide) => provide() })
testWithErrors('@db the email is shown before it is sent', async ({ page, context }) => {
  const event = makeEvent({ set: { kind: `'hackathon'` } })
  const person = await keeper()
  sql(`insert into private.contacts (person, name, email, source)
    values (gen_random_uuid(), 'Test Person', '${address()}', 'hand')`)
  await openSession(context, person, true)
  await page.goto('/dashboard/contacts/invite')
  await page.getByLabel('Event', { exact: true }).selectOption(String(event.id))
  await page.getByLabel('Your words').fill('Two <b>days</b>, one idea.')
  await page.getByLabel('Subject').fill('Come and build')
  await button(page, 'See the email').click()
  const email = page.frameLocator('iframe[title="The email"]')
  await expect(email.getByText('Two <b>days</b>, one idea.').first()).toBeVisible()
  await looksRight(page, 'preview')
})

test('@db the pages stay closed without the right', async ({ page, context }) => {
  await openSession(context, await makePerson('maintainer'), true)
  for (const path of ['', '/import', '/invite', '/1']) {
    await page.goto(`/dashboard/contacts${path}`)
    await expect(heading(page, 'Not part of your role')).toBeVisible()
  }
  await expect(page.getByRole('link', { name: 'Contacts', exact: true })).toHaveCount(0)
})

test('@db the box for news on the form to join', async ({ page }) => {
  // Joining is one switch for everybody on this database. So the answer of the server is changed here
  // instead: "it opened a moment ago", and then the real form is there.
  await page.goto('/join')
  if (await button(page, 'Tell me when it opens').isVisible()) {
    await page.route('**/join', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      const response = await route.fetch()
      const body = (await response.text()).replace('"result":"saved"', '"result":"open"')
      await route.fulfill({ response, body })
    })
    await page.getByLabel('College or personal email').fill(address())
    await button(page, 'Tell me when it opens').click()
    await expect(page.getByText('Joining opened a moment ago')).toBeVisible()
    await page.unroute('**/join')
  }
  const box = page.getByLabel('Tell me about future events and hackathons')
  await expect(box).not.toBeChecked()
  await expect(page.getByLabel('College or school')).toHaveCount(0)
  await box.check()
  await expect(page.getByLabel('College or school')).toBeVisible()
  await expect(page.getByLabel('Phone')).toHaveCount(0)
  await expect(page.getByLabel('Semester or grade')).toHaveCount(0)
  await looksRight(page, 'join')
  await page.getByLabel('Mobile number').fill('9612345678')
  await page.getByLabel('Full name').fill('Test Person')
  await page.getByLabel('College or personal email').fill(address())
  await page.getByLabel('Semester').selectOption('3')
  await button(page, 'Send').click()
  await expect(page.getByLabel('Mobile number')).toHaveAccessibleDescription(/starts with 97 or 98/)
  await box.uncheck()
  await expect(page.getByLabel('College or school')).toHaveCount(0)
})

test('@db the button "Yes, I want news again"', async ({ page }) => {
  loadEnvFile('.env.local')
  const email = address()
  const person = randomUUID()
  sql(`insert into private.contacts_left (person) values ('${person}')`)
  const question = sql(`insert into private.contact_returns (person, contact, source, note)
    values ('${person}', '${JSON.stringify({ person, name: 'Test Person', email })}', 'form', 'Join') returning id`)
  const code = createHmac('sha256', process.env.LINK_SECRET ?? '')
    .update(`news-again\n${person}\n${question}`)
    .digest('base64url')
  await page.goto(`/news/yes#id=${person}&version=${question}&code=${code}`)
  await looksRight(page, 'yes')
  expect(contact(email)).toBeNull()
  await button(page, 'Yes, I want news again').click()
  await expect(heading(page, 'You are on the list again')).toBeVisible()
  expect(contact(email)).toMatchObject({ source: 'form' })
})

test('the box for news shows its fields only after the tick', async ({ page }) => {
  await page.goto('/dristi/register')
  const box = page.getByLabel('Tell me about future events and hackathons')
  test.skip(!(await box.count()), 'No Dristi event is open here.')
  await expect(box).not.toBeChecked()
  await expect(page.getByLabel('Phone')).toHaveCount(0)
  await box.check()
  await expect(page.getByLabel('Phone')).toBeVisible()
  await looksRight(page, 'tick')
})
