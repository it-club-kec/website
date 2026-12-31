import { createHmac } from 'node:crypto'
import { loadEnvFile } from 'node:process'
import type { Page } from '@playwright/test'
import { expect, test } from '../support/browser'
import { address, removeMine } from '../support/registrations'
import { borrowSettings } from '../support/settings'
import { sql } from '../support/sql'

/** For tests that cause console errors on purpose. */
const testWithErrors = test.extend({ consoleGuard: async ({}, provide) => provide() })

const heading = (page: Page, name: string) => page.getByRole('heading', { name })
const button = (page: Page, name: string) => page.getByRole('button', { name })
const messagesOf = (email: string) =>
  sql(`select name, about, body from public.messages where email = '${email}'`)
const isWaiting = (email: string) =>
  sql(`select count(*) from public.join_waiting_list where email = '${email}'`) === '1'

test.afterEach(removeMine)

async function writeMessage(page: Page, email: string) {
  await page.getByLabel('Your name').fill('Test Person')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('What is it about?').selectOption('A certificate')
  await page.getByLabel('Message', { exact: true }).fill('My name is spelled wrong.')
}

test('the footer and the contact page lead to the college on the map', async ({ page }) => {
  await page.goto('/contact')
  const map = /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=Kathmandu\+Engineering/
  const links = [
    page.getByRole('contentinfo').getByRole('link', { name: /^Location/ }),
    page.getByRole('main').getByRole('link', { name: /^Open in Google Maps/ }),
  ]
  for (const link of links) await expect(link).toHaveAttribute('href', map)
})

test('an empty message is not sent and says what is missing', async ({ page }) => {
  await page.goto('/contact')
  await button(page, 'Send message').click()
  await expect(page.getByLabel('Your name')).toBeFocused()
  await expect(page.getByLabel('Your name')).toHaveAccessibleDescription('Fill this in.')
  await expect(page.getByLabel('What is it about?')).toHaveAccessibleDescription('Choose one.')
})

test('@db a message is saved, sent with the keyboard alone', async ({ page }) => {
  const email = address()
  await page.goto('/contact')
  await writeMessage(page, email)
  await page.getByLabel('Email').press('Enter')
  await expect(heading(page, 'Message sent')).toBeFocused()
  expect(messagesOf(email)).toBe('Test Person|certificate|My name is spelled wrong.')

  await button(page, 'Write another one').press('Enter')
  await expect(page.getByLabel('Your name')).toBeFocused()
  await expect(page.getByLabel('Your name')).toHaveValue('')
})

test('@db what the server refuses shows on its field, and nothing typed is lost', async ({
  page,
}) => {
  const email = address()
  await page.goto('/contact')
  await writeMessage(page, email)
  await page.getByLabel('Your name').fill('Win at prizes.example.test')
  await button(page, 'Send message').click()
  await expect(page.getByLabel('Your name')).toBeFocused()
  await expect(page.getByLabel('Your name')).toHaveAccessibleDescription(/Write only your name/)
  await expect(page.getByLabel('Message', { exact: true })).toHaveValue('My name is spelled wrong.')
  expect(messagesOf(email)).toBe('')
})

testWithErrors('@db without a connection nothing typed is lost', async ({ page, context }) => {
  const email = address()
  await page.goto('/contact')
  await writeMessage(page, email)
  await context.setOffline(true)
  await button(page, 'Send message').click()
  await expect(page.getByText('We could not reach the site.')).toBeVisible()
  await expect(page.getByLabel('Email')).toHaveValue(email)
  await context.setOffline(false)
  await button(page, 'Send message').click()
  await expect(heading(page, 'Message sent')).toBeFocused()
  expect(messagesOf(email)).toContain('Test Person')
})

test('@db while joining is closed, an email goes on the waiting list', async ({ page }) => {
  // Another test opens joining for a moment. This one waits until it is done.
  const putBack = await borrowSettings()
  try {
    const email = address()
    await page.goto('/join')
    await expect(heading(page, 'Joining is closed')).toBeVisible()
    await page.getByLabel('College or personal email').fill(email)
    await button(page, 'Tell me when it opens').click()
    await expect(heading(page, 'You are on the list')).toBeFocused()
    expect(isWaiting(email)).toBe(true)
  } finally {
    putBack()
  }
})

test.describe('the link that leaves the waiting list', () => {
  function waitingLink(email: string) {
    loadEnvFile('.env.local')
    const id = sql(
      `insert into public.join_waiting_list (email) values ('${email}') returning public_id`,
    )
    const code = createHmac('sha256', process.env.LINK_SECRET ?? '')
      .update(`leave-joining-list\n${id}\n1`)
      .digest('base64url')
    return { id, code }
  }

  test('@db does nothing before the button is pressed, and tells nobody the code', async ({
    page,
  }) => {
    const email = address()
    const { id, code } = waitingLink(email)
    const asked: string[] = []
    page.on('request', (request) => asked.push(request.url()))
    await page.goto(`/join/leave#id=${id}&version=1&code=${code}`, { waitUntil: 'networkidle' })
    expect(isWaiting(email)).toBe(true)
    expect(asked.join(' ')).not.toContain(code)

    await button(page, 'Leave the list').click()
    await expect(heading(page, 'You left the list')).toBeVisible()
    await expect(page.locator(':focus')).toContainText('You left the list')
    expect(isWaiting(email)).toBe(false)
  })

  test('@db a second link in the same tab asks again, for its own email', async ({ page }) => {
    const [first, second] = [address(), address()]
    const one = waitingLink(first)
    const two = waitingLink(second)
    await page.goto(`/join/leave#id=${one.id}&version=1&code=${one.code}`)
    await button(page, 'Leave the list').click()
    await expect(heading(page, 'You left the list')).toBeVisible()

    await page.goto(`/join/leave#id=${two.id}&version=1&code=${two.code}`)
    await expect(heading(page, 'Leave the list?')).toBeVisible()
    expect(isWaiting(second)).toBe(true)
    await button(page, 'Leave the list').click()
    await expect(heading(page, 'You left the list')).toBeVisible()
    expect(isWaiting(second)).toBe(false)
  })

  test('@db a broken or changed link removes nobody', async ({ page }) => {
    const email = address()
    const { id } = waitingLink(email)
    await page.goto('/join/leave')
    await button(page, 'Leave the list').click()
    await expect(page.getByText('This link is not complete.')).toBeVisible()

    await page.goto(`/join/leave#id=${id}&version=1&code=made-up`)
    await button(page, 'Leave the list').click()
    await expect(page.getByText('This link does not work.')).toBeVisible()
    expect(isWaiting(email)).toBe(true)
  })
})
