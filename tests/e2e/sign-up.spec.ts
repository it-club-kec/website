import type { Page } from '@playwright/test'
import { expect, test } from '../support/browser'
import { address, holdQueue, makeEvent, makePlace, removeMine } from '../support/registrations'
import { sql } from '../support/sql'

/** For tests that cause console errors on purpose. */
const testWithErrors = test.extend({ consoleGuard: async ({}, provide) => provide() })

const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { name })
const button = (page: Page, name: string) => page.getByRole('button', { name })
const states = (event: number) =>
  sql(
    `select string_agg(state, ',' order by id) from public.registrations where event_id = ${event}`,
  )

async function send(page: Page, email: string, words = 'Save my seat') {
  await page.getByLabel('Full name').fill('Test Person')
  await page.getByLabel('College email').fill(email)
  await button(page, words).click()
}

let release = () => {}
test.beforeEach(async () => {
  // The server tests hold the queue for up to a minute.
  test.setTimeout(120_000)
  release = await holdQueue()
})
test.afterEach(() => {
  removeMine()
  release()
})

test('@db sign up, then give the seat back, with the private link nowhere but on the page', async ({
  page,
}) => {
  const { id, slug } = makeEvent({ seats: 10 })
  const asked: string[] = []
  page.on('request', (request) => asked.push(request.url()))
  await page.goto(`/events/${slug}`)
  await expect(page.getByText('10 seats left')).toBeVisible()
  await send(page, address())

  await expect(heading(page, 'Your seat is saved')).toBeVisible()
  await expect(page.locator(':focus')).toContainText('Your seat is saved')
  await expect(page.getByText('We email this to you too')).toBeVisible()
  expect(states(id)).toBe('seat')
  const link = page.getByRole('link', { name: 'Give my seat back' })
  const code = new URLSearchParams((await link.getAttribute('href'))?.split('#')[1]).get('code')
  expect(code).toBeTruthy()
  const kept = await page.evaluate(() => [
    location.href,
    history.state,
    { ...localStorage },
    { ...sessionStorage },
  ])
  expect(JSON.stringify([kept, asked, await page.context().cookies()])).not.toContain(code)

  await link.click()
  await expect(heading(page, 'Give your place back?')).toBeVisible()
  expect(asked.join(' ')).not.toContain(code)
  expect(states(id)).toBe('seat')
  await button(page, 'Give my place back').click()
  await expect(heading(page, 'Thank you for telling us')).toBeVisible()
  await expect(page.locator(':focus')).toContainText('Made up event')
  expect(states(id)).toBe('cancelled')

  await page.reload()
  await button(page, 'Give my place back').click()
  await expect(heading(page, 'You gave this place back before')).toBeVisible()

  await page.getByRole('link', { name: 'Back to this event' }).click()
  await expect(page.getByLabel('College email')).toHaveValue('')
  await expect(page.getByText('10 seats left')).toBeVisible()
})

test('@db the next person in the same tab starts again, on the event and on the cancel page', async ({
  page,
}) => {
  const { id, slug } = makeEvent({ seats: 10 })
  const giveUp = page.getByRole('link', { name: 'Give my seat back' })
  await page.goto(`/events/${slug}`)
  await send(page, address())
  const first = (await giveUp.getAttribute('href')) ?? ''

  // Without loading the page again, because React keeps what was on it.
  await page.getByRole('link', { name: 'KEC IT Club' }).first().click()
  await expect(page).toHaveURL('/')
  await page.goBack()
  await expect(heading(page, 'Your seat is saved')).toBeVisible()
  await giveUp.click()
  await expect(page.getByText('Your place at “Made up event” goes to someone else.')).toBeVisible()
  await button(page, 'Give my place back').click()
  await expect(heading(page, 'Thank you for telling us')).toBeVisible()

  await page.getByRole('link', { name: 'Back to this event' }).click()
  await expect(heading(page, 'Your seat is saved')).toHaveCount(0)
  await send(page, address())
  await expect(heading(page, 'Your seat is saved')).toBeVisible()
  await giveUp.click()
  await expect(heading(page, 'Give your place back?')).toBeVisible()
  await button(page, 'Give my place back').click()
  await expect(heading(page, 'Thank you for telling us')).toBeVisible()
  expect(states(id)).toBe('cancelled,cancelled')

  // Another link in the same tab, then to another page and back.
  await page.evaluate((hash) => (location.hash = hash), first.split('#')[1] ?? '')
  await expect(heading(page, 'Give your place back?')).toBeVisible()
  await button(page, 'Give my place back').click()
  await expect(heading(page, 'You gave this place back before')).toBeVisible()
  await page.getByRole('link', { name: 'See other events' }).click()
  await expect(page).toHaveURL('/events')
  await page.goBack()
  await expect(heading(page, 'You gave this place back before')).toBeVisible()
})

testWithErrors(
  '@db the form of a page from before a new release says to load it again',
  async ({ page }) => {
    const { id, slug } = makeEvent()
    await page.goto(`/events/${slug}`)
    await page.route(`**/events/${slug}`, (route) =>
      route.continue({ headers: { ...route.request().headers(), 'next-action': '0'.repeat(42) } }),
    )
    await send(page, address())
    await expect(page.getByText('This page is old. Load it again.')).toBeVisible()
    expect(states(id)).toBe('')
  },
)

test('@db a full event offers its waiting list and says the place in line', async ({ page }) => {
  const { id, slug } = makeEvent({ seats: 1, waitingList: true })
  makePlace(id)
  makePlace(id, { state: 'waiting' })
  await page.goto(`/events/${slug}`)
  await expect(page.getByText('All seats are taken').first()).toBeVisible()
  await send(page, address(), 'Join the waiting list')
  await expect(heading(page, 'You are 2nd in line')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Leave the waiting list' })).toBeVisible()
  expect(states(id)).toBe('seat,waiting,waiting')
})

test('@db the same email twice says only to check the inbox and keeps what was typed', async ({
  page,
}) => {
  const { id, slug } = makeEvent({ seats: 5 })
  const { email } = makePlace(id)
  await page.goto(`/events/${slug}`)
  await send(page, email)
  await expect(page.locator(':focus')).toContainText('Check your inbox')
  await expect(page.getByLabel('College email')).toHaveValue(email)
  await expect(page.getByRole('link', { name: 'Give my seat back' })).toHaveCount(0)
  expect(states(id)).toBe('seat')
})

test('@db the last seat goes to someone else while the page is open', async ({ page }) => {
  const { id, slug } = makeEvent({ seats: 1 })
  await page.goto(`/events/${slug}`)
  makePlace(id)
  await send(page, address())
  await expect(page.getByText('If someone gives a seat back')).toBeVisible()
  await expect(page.locator(':focus')).toContainText('All seats are taken')
  await expect(page.getByLabel('College email')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'See other events' })).toBeVisible()
})

test('@db sign-up is closed by hand while the page is open', async ({ page }) => {
  const { id, slug } = makeEvent()
  await page.goto(`/events/${slug}`)
  sql(`update public.events set closed_by_hand = true where id = ${id}`)
  await send(page, address())
  await expect(page.locator(':focus')).toContainText('Sign-up is closed')
  expect(states(id)).toBe('')
})

test('@db a computer with a fast clock is told to wait', async ({ page }) => {
  const { id, slug } = makeEvent({ set: { opens_at: `now() + interval '1 hour'` } })
  await page.clock.install({ time: Date.now() + 2 * 3_600_000 })
  await page.goto(`/events/${slug}`)
  await send(page, address())
  await expect(page.locator(':focus')).toContainText('Sign-up is not open yet')
  await expect(page.getByLabel('Full name')).toHaveValue('Test Person')
  expect(states(id)).toBe('')
})

testWithErrors('@db without a connection nothing typed is lost', async ({ page, context }) => {
  const { id, slug } = makeEvent()
  const email = address()
  await page.goto(`/events/${slug}`)
  await context.setOffline(true)
  await send(page, email)
  await expect(page.getByRole('main').getByRole('alert')).toBeVisible()
  await expect(page.getByLabel('College email')).toHaveValue(email)
  await context.setOffline(false)
  await button(page, 'Save my seat').click()
  await expect(heading(page, 'Your seat is saved')).toBeVisible()
  expect(states(id)).toBe('seat')
})

test('@db too many tries with one email', async ({ page }) => {
  const { id, slug } = makeEvent()
  const { email } = makePlace(id)
  await page.goto(`/events/${slug}`)
  for (let tries = 0; tries < 4; tries++) {
    await send(page, email)
    await expect(button(page, 'Save my seat')).toBeEnabled()
  }
  await expect(page.getByText('Too many tries. Wait a minute and try again.')).toBeVisible()
  await expect(page.getByLabel('College email')).toHaveValue(email)
})

test('@db reminders are chosen at sign-up and changed on the page of the QR code', async ({
  page,
}) => {
  await page.goto(`/events/${makeEvent().slug}`)
  await page.getByLabel('Full name').fill('Asha Rai')
  await page.getByLabel('College email').fill(address())
  await page.getByLabel('3 days before').check()
  await page.getByRole('button', { name: 'Save my seat' }).click()
  const back = page.getByRole('link', { name: 'Give my seat back' })
  await page.goto((await back.getAttribute('href'))!.replace('/cancel-seat', '/ticket'))

  await expect(page.getByLabel('3 days before')).toBeChecked()
  await expect(page.getByLabel('1 day before')).toBeChecked()
  await page.getByLabel('1 day before').uncheck()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Saved. You get exactly these.')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('3 days before')).toBeChecked()
  await expect(page.getByLabel('1 day before')).not.toBeChecked()
})

test('@db a broken or changed cancel link changes nothing', async ({ page }) => {
  const { id } = makeEvent()
  const { publicId } = makePlace(id)
  await page.goto('/cancel-seat')
  await button(page, 'Give my place back').click()
  await expect(page.getByText('This link is not complete.')).toBeVisible()

  await page.goto(`/cancel-seat#id=${publicId}&version=1&code=made-up`)
  await expect(page.getByText('This link is not complete.')).toHaveCount(0)
  await button(page, 'Give my place back').click()
  await expect(page.getByText('This link does not work.')).toBeVisible()
  expect(states(id)).toBe('seat')
})

test('@db after the start a place cannot be given back any more', async ({ page }) => {
  const { id, slug } = makeEvent({ seats: 5 })
  await page.goto(`/events/${slug}`)
  await send(page, address())
  await page.getByRole('link', { name: 'Give my seat back' }).click()
  await expect(heading(page, 'Give your place back?')).toBeVisible()
  sql(`update public.events set starts_at = now() - interval '1 minute' where id = ${id}`)
  await button(page, 'Give my place back').click()
  await expect(heading(page, 'This event has already started')).toBeVisible()
  await expect(page.locator(':focus')).toContainText('Made up event')
  expect(states(id)).toBe('seat')
})
