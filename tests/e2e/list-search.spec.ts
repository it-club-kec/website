import AxeBuilder from '@axe-core/playwright'
import type { Browser, Page } from '@playwright/test'
import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { openSession } from '../support/sessions'
import { sql, tag } from '../support/sql'

const run = tag()

test.beforeAll(() => {
  sql(`insert into public.events (slug, title, kind, place, starts_at, ends_at, state)
      select 'find-' || n || '-${run}', 'Findable no' || n || 'x ${run}', 'talk', 'Block-' || chr(64 + n % 2 + 1),
        now() + n * interval '1 day', now() + n * interval '1 day' + interval '1 hour',
        case when n <= 5 then 'draft' else 'published' end
      from generate_series(1, 25) n;
    insert into public.messages (name, email, body) values
      ('Sample One', 'one@${run}.example.test', 'Is the lab open?'),
      ('Sample Two', 'two@${run}.example.test', 'Another question')`)
})
test.afterAll(() => {
  sql(`delete from public.events where slug like '%-${run}';
    delete from public.posts where slug like '%-${run}';
    delete from public.messages where email like '%@${run}.example.test';
    delete from public.join_requests where email like '%@${run}.example.test'`)
  removePeople()
})

async function open(
  browser: Browser,
  path: string,
  look: Parameters<Browser['newContext']>[0] = {},
) {
  const context = await browser.newContext(look)
  const person = await makePerson('admin')
  await openSession(context, person, true)
  const page = await context.newPage()
  await page.goto(path)
  return { page, person }
}
const field = (page: Page) => page.getByRole('searchbox').filter({ visible: true })
const status = (page: Page) =>
  page.getByRole('search').locator('xpath=../../following-sibling::p[1]')
const lines = (page: Page) => page.getByRole('list', { name: / events, / }).getByRole('listitem')

test('@db find an event while typing, with filters, pages, Back and reload', async ({
  browser,
}) => {
  const { page } = await open(browser, '/dashboard/events')
  await expect(async () => {
    await page.keyboard.press('/')
    await expect(field(page)).toBeFocused({ timeout: 500 })
  }).toPass()
  await page.keyboard.type(`findable ${run}`)
  await expect(status(page)).toHaveText(`25 found for “findable ${run}”`)
  await expect(field(page)).toBeFocused()
  await expect(page).toHaveURL(`/dashboard/events?q=findable+${run}`)
  await expect(lines(page)).toHaveCount(20)

  await page.getByRole('link', { name: 'Page 2', exact: true }).click()
  await expect(lines(page)).toHaveCount(5)
  await expect(field(page)).toHaveValue(`findable ${run}`)
  await page.getByRole('link', { name: 'Draft', exact: true }).click()
  await expect(status(page)).toHaveText(`5 found for “findable ${run}”`)
  await expect(page).toHaveURL(`/dashboard/events?show=draft&q=findable+${run}`)

  // The key for it is another one on every system.
  await field(page).evaluate((input: HTMLInputElement) => {
    input.focus()
    input.setSelectionRange(input.value.length, input.value.length)
  })
  await page.keyboard.type(' block-b')
  await expect(status(page)).toHaveText(`3 found for “findable ${run} block-b”`)
  await lines(page).first().getByRole('link').first().click()
  await expect(page).toHaveURL(/\/dashboard\/events\/\d+/)
  await page.goBack()
  await expect(field(page)).toHaveValue(`findable ${run} block-b`)
  await expect(lines(page)).toHaveCount(3)
  await page.reload()
  await expect(field(page)).toHaveValue(`findable ${run} block-b`)
  await expect(lines(page)).toHaveCount(3)

  await field(page).fill(`zzz ${run}`)
  await expect(page.getByText('Nothing found')).toBeVisible()
  await page.getByRole('button', { name: 'Show the whole list' }).click()
  await expect(field(page)).toBeFocused()
  await expect(field(page)).toHaveValue('')
  await expect(page).toHaveURL('/dashboard/events?show=draft')
  await field(page).fill(run)
  await expect(lines(page)).toHaveCount(5)
  await page.keyboard.press('Escape')
  await expect(field(page)).toHaveValue('')
  await expect(page).toHaveURL('/dashboard/events?show=draft')
})

test('@db on a slow network an old answer never replaces a newer one', async ({ browser }) => {
  const { page } = await open(browser, '/dashboard/events')
  const asked: string[] = []
  await page.route(/\/dashboard\/events\?.*q=/, async (route) => {
    const words = new URL(route.request().url()).searchParams.get('q') ?? ''
    asked.push(words)
    // The first words get their answer last.
    await new Promise((done) => setTimeout(done, words.includes('no1') ? 500 : 3000))
    await route.continue().catch(() => {})
  })
  await field(page).fill(run)
  await expect.poll(() => asked.length).toBe(1)
  await field(page).fill(`findable no1 ${run}`)
  await expect(status(page)).toHaveText(`11 found for “findable no1 ${run}”`)
  await page.waitForTimeout(3500)
  await expect(status(page)).toHaveText(`11 found for “findable no1 ${run}”`)
  await expect(field(page)).toHaveValue(`findable no1 ${run}`)
  await expect(page).toHaveURL(`/dashboard/events?q=findable+no1+${run}`)
  expect(asked).toEqual([run, `findable no1 ${run}`])

  // A filter that is pressed before the answer comes takes the new words along.
  await field(page).fill(`findable no2 ${run}`)
  await page.getByRole('link', { name: 'Draft', exact: true }).click()
  await expect(status(page)).toHaveText(`1 found for “findable no2 ${run}”`, { timeout: 10_000 })
  await expect(page).toHaveURL(`/dashboard/events?show=draft&q=findable+no2+${run}`)
})

test('@db words that were typed before the page is ready are searched too', async ({ browser }) => {
  const { page } = await open(browser, '/dashboard')
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await new Promise((done) => setTimeout(done, 1500))
    await route.continue().catch(() => {})
  })
  await page.goto('/dashboard/events', { waitUntil: 'commit' })
  await field(page).fill(run)
  expect(await page.evaluate(() => 'next' in window)).toBe(false)
  await expect(status(page)).toHaveText(`25 found for “${run}”`, { timeout: 15_000 })
})

test('@db find a guide and the older ones behind it', async ({ browser }) => {
  const { page, person } = await open(browser, '/dashboard/guides')
  sql(`insert into public.posts (kind, slug, title, author, author_name) select 'guide', 'g-' || n || '-${run}',
    'Guide ' || n || ' ${run}', '${person.id}', 'Sample Writer' from generate_series(1, 32) n`)
  await field(page).fill(`sample ${run}`)
  await expect(status(page)).toHaveText(`32 found for “sample ${run}”`)
  await page.getByRole('link', { name: 'Show older' }).click()
  await expect(status(page)).toHaveText(`More for “sample ${run}”`)
  const guides = page.getByRole('list', { name: /^Guides, / })
  await expect(guides.getByRole('listitem')).toHaveCount(2)
})

test('@db find a message, and its words never stand in an address', async ({ browser }) => {
  const { page } = await open(browser, '/dashboard/inbox/messages')
  const addresses: string[] = []
  page.on('request', (request) => addresses.push(request.url()))
  await field(page).fill(`one@${run}`)
  await expect(status(page)).toHaveText(`1 found for “one@${run}”`)
  await expect(page.getByRole('link', { name: /the message from Sample/ })).toHaveCount(1)
  await field(page).fill(run)
  await expect(page.getByRole('link', { name: /the message from Sample/ })).toHaveCount(2)
  await expect(page).toHaveURL('/dashboard/inbox/messages')
  expect(addresses.filter((address) => address.includes(run))).toEqual([])
  await page.keyboard.press('Escape')
  await expect(status(page)).toBeHidden()
})

test('@db answer somebody who was found, and find an account', async ({ browser }) => {
  sql(
    `insert into public.join_requests (name, email) values ('Sample Three', 'three@${run}.example.test')`,
  )
  const { page, person } = await open(browser, '/dashboard/inbox')
  await field(page).fill(`three@${run}`)
  await expect(page.getByRole('button', { name: 'Accept Sample Three' })).toBeVisible()
  sql(
    `update public.join_requests set state = 'declined', decided_at = now() where email like '%@${run}.example.test'`,
  )
  await field(page).press('Enter')
  await expect(page.getByRole('heading', { name: 'Answered' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Accept Sample Three' })).toHaveCount(0)
  sql(`delete from public.join_requests where email like '%@${run}.example.test'`)

  await page.goto('/dashboard/people')
  await field(page).fill(person.email)
  await expect(status(page)).toHaveText(`1 found for “${person.email}”`)
  await expect(page.getByRole('listitem').filter({ hasText: person.email })).toHaveCount(1)
  await expect(field(page)).toBeFocused()
})

test('@db a long list stands under its months, and jumps to one', async ({ browser }) => {
  const title = `Month ${run}`
  sql(`insert into public.events (slug, title, kind, starts_at, ends_at) values
    ('month-a-${run}', '${title} A', 'talk', '2087-01-31T18:30:00Z', '2087-02-01T10:00:00Z'),
    ('month-b-${run}', '${title} B', 'talk', '2087-01-10T06:00:00Z', '2087-01-10T10:00:00Z')`)
  try {
    const { page } = await open(browser, `/dashboard/events?q=${encodeURIComponent(title)}`)
    await expect(page.getByRole('region', { name: 'February 2087' })).toContainText(`${title} A`)
    await expect(page.getByRole('region', { name: 'January 2087' })).toContainText(`${title} B`)
    const month = page.getByRole('combobox', { name: 'Month' })
    await month.selectOption('January 2087')
    await expect(page).toHaveURL(/when=2087-01/)
    await expect(page.getByText(`${title} A`)).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'January 2087' })).toContainText(`${title} B`)
    await month.selectOption('All of 2087')
    await expect(page.getByText(`${title} A`)).toBeVisible()
    await month.selectOption('Any time')
    await expect(page).not.toHaveURL(/when=/)
  } finally {
    sql(`delete from public.events where slug like 'month-%-${run}'`)
  }
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`@db every list with a search fits and is readable, ${colorScheme}`, async ({ browser }) => {
    test.slow()
    const { page } = await open(browser, '/dashboard/events', {
      colorScheme,
      viewport: { width: 320, height: 800 },
    })
    const overflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    const paths = [
      ...['events', 'albums', 'guides', 'blog', 'review', 'pages', 'pages/addresses', 'notices'],
      ...['people', 'inbox', 'inbox/messages'],
    ]
    for (const path of paths) {
      await page.goto(`/dashboard/${path}`)
      for (const words of ['e', 'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz']) {
        await field(page).fill(words)
        await expect(status(page), path).toContainText('found for')
        expect(await overflow(), path).toBeLessThanOrEqual(0)
        const { violations } = await new AxeBuilder({ page }).include('main').analyze()
        expect(violations.map(({ id, nodes }) => [path, id, nodes[0]?.html])).toEqual([])
      }
      await page.addStyleTag({ content: 'html { font-size: 200% }' })
      expect(await overflow(), `${path} with large text`).toBeLessThanOrEqual(0)
    }
  })
}
