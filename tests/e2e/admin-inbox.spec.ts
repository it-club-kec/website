import { readFile } from 'node:fs/promises'
import { AxeBuilder } from '@axe-core/playwright'
import type { BrowserContext, Page } from '@playwright/test'
import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { badCv, isBad } from '../support/cv'
import { address, removeMine } from '../support/registrations'
import { openSession } from '../support/sessions'
import { borrowSettings } from '../support/settings'
import { sql, tag } from '../support/sql'

test.afterAll(() => {
  removeMine()
  removePeople()
})

const seen = { visible: true } as const
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name }).filter(seen)

async function asAdmin(context: BrowserContext, path: string) {
  const person = await makePerson('admin')
  await openSession(context, person, true)
  const page = await context.newPage()
  await page.goto(path)
  return { page, person }
}

const makeMessage = (text: string) =>
  sql(`insert into public.messages (request_id, name, email, about, body)
    values (gen_random_uuid(), 'Test Person', '${address()}', 'question', '${text}') returning id`)

test('@db accept a request with own words, by keyboard, and see that the email waits', async ({
  context,
}) => {
  const [name, email] = [`Person ${tag()}`, address()]
  sql(`insert into public.join_requests (name, email, message, created_at)
    values ('${name}', '${email}', 'Hello', '2001-01-01')`)
  const { page } = await asAdmin(context, '/dashboard/inbox')
  const card = page.getByRole('listitem').filter({ hasText: name })
  await card.getByRole('button', { name: 'Accept' }).focus()
  await page.keyboard.press('Enter')
  const words = page.getByRole('dialog').getByLabel('Email they get')
  await expect(words).toHaveValue(new RegExp(`^Hi ${name},\n\nYou are in`))
  await words.fill('')
  await button(page, 'Accept and send').click()
  await expect(page.getByText('Fill this in.')).toBeVisible()
  await expect(words).toBeFocused()
  await page.keyboard.type('Welcome. We meet on Friday.')
  await button(page, 'Accept and send').click()

  await expect(page.getByText('Request accepted')).toBeVisible()
  const answered = page.getByRole('region', { name: 'Answered' }).getByRole('listitem')
  await expect(answered.filter({ hasText: name })).toContainText('Email is on its way')
  // The button that was pressed is gone. The focus is still in the part where the person works.
  await expect(card.getByRole('button', { name: 'Accept' })).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY')
  expect(sql(`select state, reply from public.join_requests where email = '${email}'`)).toBe(
    'accepted|Welcome. We meet on Friday.',
  )
})

test('@db answer a message: nothing typed is lost, and the second admin hears of it', async ({
  browser,
}) => {
  const text = `Question ${tag()}`
  const id = makeMessage(text)
  const path = `/dashboard/inbox/messages/${id}`
  const { page, person } = await asAdmin(await browser.newContext(), path)
  const { page: other } = await asAdmin(await browser.newContext(), path)

  await page.getByLabel('Your reply').fill('Half an answer')
  await page.getByRole('link', { name: /^New members/ }).click()
  await expect(page.getByRole('dialog', { name: 'Leave without saving?' })).toBeVisible()
  await button(page, 'Stay here').click()
  await expect(page.getByLabel('Your reply')).toHaveValue('Half an answer')

  await button(page, 'Give to someone').click()
  await page.getByRole('dialog').getByLabel('Person').selectOption(person.id)
  await button(page, 'Save').click()
  await expect(page.getByText('Given to Test Person.')).toBeVisible()
  await expect(page.getByLabel('Your reply')).toHaveValue('Half an answer')

  await other.getByLabel('Your reply').fill('My answer')
  await button(other, 'Send reply').click()
  await expect(other.getByText('Your answer is on its way')).toBeVisible()
  await expect(other.getByRole('heading', { name: 'Our answer' })).toBeVisible()

  await button(page, 'Send reply').click()
  await expect(page.getByText(/Somebody else answered this message already/)).toBeVisible()
  await expect(page.getByLabel('Your reply')).toHaveValue('Half an answer')
  await button(other, 'Mark as done').click()
  await expect(button(other, 'Open again')).toBeVisible()
  expect(sql(`select state, reply from public.messages where id = ${id}`)).toBe('done|My answer')
})

test('@db on a phone a message opens where it can be read', async ({ context }) => {
  for (let i = 0; i < 8; i++) makeMessage(`Another question ${i}`)
  const id = makeMessage('The one to read')
  const { page } = await asAdmin(context, '/dashboard/inbox/messages')
  await page.setViewportSize({ width: 390, height: 700 })
  const link = page.locator(`a[href="/dashboard/inbox/messages/${id}#message"]`)
  await link.click()
  await expect(page).toHaveURL(new RegExp(`/${id}#message$`))
  await expect(
    page.getByRole('group', { name: 'The open message' }).getByText('The one to read'),
  ).toBeInViewport()
})

test('@db open and close joining: the Join page follows at once', async ({ browser }) => {
  const putBack = await borrowSettings()
  try {
    const waiting = address()
    sql(`update public.site_settings set joining_open = false, joining_closed_text = '';
      insert into public.join_waiting_list (email) values ('${waiting}')`)
    const { page } = await asAdmin(await browser.newContext(), '/dashboard/inbox/joining')
    const visitor = await (await browser.newContext()).newPage()

    const words = `Come back in spring ${tag()}`
    await page.getByLabel('Message on the page').fill(words)
    await page.getByLabel('Close by itself on').fill('2020-01-01T10:00')
    await button(page, 'Save').click()
    await expect(page.getByText('This is over already. Choose a later time.')).toBeVisible()
    await expect(page.getByLabel('Close by itself on')).toBeFocused()
    await page.getByLabel('Close by itself on').fill('')
    await button(page, 'Save').click()
    await expect(page.getByText('Saved', { exact: true })).toBeVisible()
    await expect(async () => {
      await visitor.goto('/join')
      await expect(visitor.getByText(words)).toBeVisible({ timeout: 500 })
    }).toPass()

    await page.getByRole('switch', { name: 'New members can join' }).click()
    await expect(page.getByRole('dialog')).toContainText('You cannot take the email back.')
    await button(page, 'Not yet').click()
    await expect(page.getByRole('switch', { name: 'New members can join' })).not.toBeChecked()
    await button(page, 'Open joining').click()
    await button(page, /^Open and email/).click()
    await expect(page.getByRole('alert').filter({ hasText: 'Joining is open' })).toBeVisible()
    // A table on a computer and a list on a phone.
    const line = page.locator('tr, li').filter({ hasText: waiting }).filter(seen)
    await expect(line).toContainText('Told')
    await visitor.goto('/join')
    await expect(visitor.getByLabel('Full name')).toBeVisible()

    const email = address()
    const cv = visitor.getByLabel('Choose or drop your CV')
    const pdf = { name: 'cv.pdf', mimeType: 'application/pdf' }
    await cv.setInputFiles({ ...pdf, buffer: Buffer.from('MZ this is a program') })
    await visitor.getByLabel('Full name').fill('Test Person')
    await visitor.getByLabel('College or personal email').fill(email)
    await visitor.getByLabel('Mobile number').fill('01-4412345')
    await visitor.getByLabel('Semester').selectOption('3')
    await button(visitor, 'Send').click()
    await expect(visitor.getByText('A mobile number has 10 digits, like 98XXXXXXXX.')).toBeVisible()
    await visitor.getByLabel('Mobile number').fill('+977 981 234 5678')
    await button(visitor, 'Send').click()
    await expect(visitor.getByText(/^This is not a PDF/)).toBeVisible()
    expect((await new AxeBuilder({ page: visitor }).analyze()).violations).toEqual([])
    await cv.setInputFiles({ ...pdf, buffer: await badCv() })
    await button(visitor, 'Send').click()
    await expect(visitor.getByRole('heading', { name: 'Request sent' })).toBeFocused()

    const inbox = await page.context().newPage()
    await inbox.goto('/dashboard/inbox')
    await inbox.getByLabel('Name, email or words').fill(email)
    await expect(inbox.getByRole('link', { name: '9812345678' }).first()).toBeVisible()
    const [file] = await Promise.all([
      inbox.waitForEvent('download'),
      inbox.getByRole('link', { name: 'Download the CV of Test Person' }).first().click(),
    ])
    const saved = await readFile(await file.path())
    expect(saved.subarray(0, 5).toString()).toBe('%PDF-')
    expect(isBad(saved)).toBe(false)
    await inbox.close()

    await button(page, 'Close joining').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Close joining' }).click()
    await expect(page.getByRole('heading', { name: 'Joining is closed' })).toBeVisible()
    await visitor.goto('/join')
    await expect(visitor.getByRole('heading', { name: 'Joining is closed' })).toBeVisible()
  } finally {
    putBack()
  }
})
