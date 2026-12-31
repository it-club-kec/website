import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { awake, expect, test } from '../support/browser'

const addresses = [
  '/events',
  '/events/first-website',
  '/events/winter-hackathon',
  '/events/laptop-clinic',
  '/events/past-workshop',
  '/cancel-seat',
]
const width = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth)
const links = (page: Page) => page.getByRole('main').getByRole('article').getByRole('link')
const filter = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

/** The made-up dates move along with today, so a test reads them from the page. */
async function moment(page: Page, slug: string, name: 'opensAt' | 'startsAt' | 'endsAt') {
  const html = await (await page.request.get(`/events/${slug}`)).text()
  const [, at] = html.match(new RegExp(`${name}\\\\":\\\\"([^"\\\\]+)`)) ?? []
  expect(at, name).toBeTruthy()
  return Date.parse(at!)
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`accessibility, ${colorScheme}`, () => {
    test.use({ colorScheme, contextOptions: { reducedMotion: 'reduce' } })
    for (const path of addresses) {
      test(`${path} has one headline and no problems`, async ({ page }) => {
        await page.goto(path)
        await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
        const { violations } = await new AxeBuilder({ page }).analyze()
        expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.target}`)).toEqual([])
      })
    }
  })
}

test('nothing is wider than a 320 px screen, also with text at 200%', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  for (const path of addresses) {
    await page.goto(path)
    expect(await width(page), path).toBeLessThanOrEqual(320)
    await page.addStyleTag({ content: 'html { font-size: 32px }' })
    expect(await width(page), `${path}, large text`).toBeLessThanOrEqual(320)
  }
})

test('the form opens by itself at the exact moment, and not a millisecond earlier', async ({
  page,
}) => {
  const opens = await moment(page, 'later-talk', 'opensAt')
  await page.clock.install({ time: opens - 60_000 })
  await page.goto('/events/later-talk')
  await page.clock.pauseAt(opens - 1)
  await expect(page.getByText(/^Opens today, /)).toBeVisible()
  await expect(page.getByLabel('Full name')).toHaveCount(0)
  await page.clock.runFor(1)
  await expect(page.getByLabel('Full name')).toBeVisible()
  await expect(page.getByText(/^Closes /)).toBeVisible()
})

test('an event moves to the past when it ends, and the next one takes its place', async ({
  page,
}) => {
  const title = page.locator('#next-event')
  const ends = await moment(page, 'winter-hackathon', 'endsAt')
  await page.clock.install({ time: ends - 60_000 })
  await page.goto('/events')
  await page.clock.pauseAt(ends - 1)
  await expect(title).toHaveText('Winter hackathon')
  await expect(page.getByText('On now')).toBeVisible()
  await page.clock.runFor(1)
  await expect(title).not.toHaveText('Winter hackathon')
  await expect(links(page).filter({ hasText: 'Winter hackathon' }).first()).toHaveAccessibleName(
    'Winter hackathon',
  )
})

test.describe('on a computer far away', () => {
  test.use({ timezoneId: 'America/Los_Angeles', viewport: { width: 1440, height: 900 } })

  test('every time is the time in Nepal', async ({ page }) => {
    await page.clock.install({ time: Date.parse('2027-01-06T18:20:00Z') })
    await page.goto('/events')
    await expect(page.getByText('January 2027')).toBeVisible()
    await expect(page.locator('[aria-current=date]')).toHaveText(/^7/)
    await page.goto('/events/open-workshop')
    await expect(page.getByText('10:00 to 13:00')).toBeVisible()
  })
})

test('a filter shows only its kind, and says how many there are', async ({ page }) => {
  await page.goto('/events')
  const all = await links(page).count()
  await awake(filter(page, 'Contests'))
  await filter(page, 'Contests').focus()
  await page.keyboard.press('Enter')
  await expect(filter(page, 'Contests')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('main').getByRole('status').first()).toHaveText(
    /^\d+ coming up, \d+ past$/,
  )
  expect(await links(page).count()).toBeLessThan(all)
  await expect(links(page).filter({ hasText: 'Winter hackathon' })).not.toHaveCount(0)
  await expect(links(page).filter({ hasText: 'Build your first website' })).toHaveCount(0)

  await filter(page, 'Past').click()
  await expect(page.getByRole('heading', { name: 'Coming up' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Past events' })).toBeVisible()
})

test('a day in the calendar leads to its event, with the keyboard only', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const starts = await moment(page, 'winter-hackathon', 'startsAt')
  await page.clock.install({ time: starts - 32 * 86_400_000 })
  await page.goto('/events')
  const calendar = page.getByRole('region', { name: 'Calendar' })
  const days = calendar.getByRole('link', { name: /Winter hackathon/ })
  for (let month = 0; month < 3 && (await days.count()) < 2; month++) {
    await calendar.getByRole('button', { name: 'Next month' }).focus()
    await page.keyboard.press('Enter')
  }
  await expect(days).toHaveCount(2)
  await days.first().focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/events/winter-hackathon')
  await expect(page.getByRole('link', { name: 'Fill in the form' })).toHaveAttribute(
    'rel',
    'noopener noreferrer',
  )
})

test('without JavaScript the date, the place and the list are there', async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage()
  await page.goto('/events')
  await expect(links(page).filter({ hasText: 'Winter hackathon' })).not.toHaveCount(0)
  await page.goto('/events/first-website')
  await expect(page.getByText('Computer lab').first()).toBeVisible()
  await expect(page.getByText(/^\d+ seats left$/)).toBeVisible()
  for (const path of ['/events/first-website', '/cancel-seat']) {
    await page.goto(path)
    // Searching by text leaves out what is inside "noscript".
    const reason = page.locator('main noscript p')
    await expect(reason).toBeVisible()
    await expect(reason).toContainText('This form needs JavaScript.')
  }
})

test('the calendar file is one event, and Google gets the same times', async ({
  page,
  request,
}) => {
  await page.goto('/events/first-website')
  const file = await page.getByRole('link', { name: 'Apple and others' }).getAttribute('href')
  const response = await request.get(file!)
  expect(response.headers()['content-type']).toBe('text/calendar; charset=utf-8')
  const text = await response.text()
  expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(1)
  const google = new URL((await page.getByRole('link', { name: /^Google/ }).getAttribute('href'))!)
  const [start, end] = google.searchParams.get('dates')!.split('/')
  expect(text).toContain(`DTSTART:${start}\r\nDTEND:${end}\r\n`)

  expect(text.match(/BEGIN:VALARM/g)).toHaveLength(3)
  const outlook = page.getByRole('link', { name: /^Outlook/ })
  const there = new URL((await outlook.getAttribute('href'))!)
  expect(there.searchParams.get('startdt')!.replace(/[-:]|\.000/g, '')).toBe(start)

  const download = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Apple and others' }).click()
  expect((await download).suggestedFilename()).toBe('first-website.ics')
})

test('a calendar can follow all events at one address', async ({ page, request }) => {
  await page.goto('/events')
  const link = page.getByRole('link', { name: 'Follow our calendar' })
  expect(await link.getAttribute('href')).toMatch(/^webcal:\/\/.+\/events\/calendar\.ics$/)
  const response = await request.get('/events/calendar.ics')
  expect(response.headers()['content-type']).toBe('text/calendar; charset=utf-8')
  const text = await response.text()
  expect(text).toContain('/events/first-website')
  expect(text).not.toContain('BEGIN:VALARM')
})

test('an unknown or unpublished event answers 404 the first time', async ({ page, request }) => {
  expect((await page.goto('/events/no-such-thing'))?.status()).toBe(404)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator('meta[name=robots]').first()).toHaveAttribute('content', 'noindex')
  expect((await request.get('/events/no-such-thing/calendar.ics')).status()).toBe(404)
})
