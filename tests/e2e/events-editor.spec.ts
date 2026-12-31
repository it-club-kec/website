import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { makeEvent, makePlace, mine, removeMine } from '../support/registrations'
import { openSession } from '../support/sessions'
import { sql, tag } from '../support/sql'

test.afterAll(() => {
  removeMine()
  removePeople()
})

// A page that was being built during the save shows the old words for 10 more seconds, see `clearCache`.
const onTheSite = { timeout: 15_000 }
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })
// Next keeps the page before this one, hidden, for the way back.
const field = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true }).filter({ visible: true })
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true }).first()
const toast = (page: Page, words: string) => page.getByRole('status').filter({ hasText: words })
const row = (page: Page, slug: string) =>
  page.getByRole('listitem').filter({ hasText: `/events/${slug}` })

async function openAs(page: Page, address: string, role: 'maintainer' | 'writer' = 'maintainer') {
  await openSession(page.context(), await makePerson(role), role === 'maintainer')
  await page.goto(address)
}

test('@db an event goes from a draft to the website, back, to the trash and out of it', async ({
  page,
  browser,
}) => {
  test.slow()
  await openAs(page, '/dashboard/events')
  await page.getByRole('link', { name: 'New event' }).click()
  await expect(heading(page, 'New event')).toBeVisible()

  const title = `Soldering for beginners ${mine}`
  await field(page, 'Title').fill(title)
  await expect(field(page, 'Link')).toHaveValue(`/events/soldering-for-beginners-${mine}`)
  const slug = `${mine}-${tag()}`
  await field(page, 'Link').fill(`/events/${slug}`)
  // The link is no longer the page's own idea, so it stays.
  await field(page, 'Title').fill(`${title}!`)
  await expect(field(page, 'Link')).toHaveValue(`/events/${slug}`)

  await field(page, 'Date').fill('2027-03-12')
  await field(page, 'Starts').fill('14:00')
  await field(page, 'Ends').fill('13:00')
  await field(page, 'Place').fill('Electronics lab')
  await field(page, 'What people will do').fill('Solder a small lamp and take it home.')
  await page.getByRole('button', { name: 'Add a line' }).click()
  await expect(field(page, 'Starts').nth(1)).toBeFocused()
  await field(page, 'Starts').nth(1).fill('14:30')
  await field(page, 'What happens').fill('Heat the iron')

  const saveDraft = page.getByRole('button', { name: 'Save the draft' }).first()
  await saveDraft.click()
  await expect(field(page, 'Ends')).toHaveAttribute('aria-invalid', 'true')
  await expect(field(page, 'Ends')).toBeFocused()
  await field(page, 'Ends').fill('16:00')
  await expect(page.getByText('14:00 to 16:00')).toBeVisible()
  await saveDraft.click()
  await expect(page).toHaveURL(/\/dashboard\/events\/\d+\/details$/)
  await expect(heading(page, `${title}!`)).toBeVisible()

  const visitor = await (await browser.newContext()).newPage()
  expect((await visitor.goto(`/events/${slug}`))?.status()).toBe(404)

  await page.getByRole('link', { name: 'Preview' }).click()
  await expect(page.getByText('This is how the saved version looks')).toBeVisible()
  await expect(page.getByText('Heat the iron')).toBeVisible()
  await expect(page.getByText('14:30').first()).toBeVisible()
  await page.getByRole('link', { name: 'Go on editing' }).click()

  await page.getByRole('button', { name: 'Publish' }).click()
  await expect(toast(page, 'Published')).toBeVisible()
  await expect(async () => {
    expect((await visitor.goto(`/events/${slug}`))?.status()).toBe(200)
  }).toPass(onTheSite)
  await expect(heading(visitor, `${title}!`)).toBeVisible()
  await expect(visitor.getByText('Heat the iron')).toBeVisible()

  // The note about the draft would look like the answer to the next save.
  await expect(toast(page, 'Saved')).toHaveCount(0, { timeout: 10_000 })
  await field(page, 'Place').fill('Room 12')
  await save(page).click()
  await expect(toast(page, 'Saved')).toBeVisible()
  await expect(async () => {
    await visitor.reload()
    await expect(visitor.getByText('Room 12').first()).toBeVisible({ timeout: 1000 })
  }).toPass(onTheSite)

  await page.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Take off the site' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Take off the site' }).click()
  await expect(page.getByRole('button', { name: 'Publish' })).toBeVisible()
  await expect(async () => {
    expect((await visitor.goto(`/events/${slug}`))?.status()).toBe(404)
  }).toPass(onTheSite)

  await page.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page).toHaveURL('/dashboard/events')
  await expect(row(page, slug)).toHaveCount(0)
  await page.getByRole('link', { name: 'Trash' }).click()
  await row(page, slug)
    .getByRole('button', { name: /^Bring back/ })
    .click()
  await expect(row(page, slug)).toHaveCount(0)
  await page.getByRole('link', { name: 'Draft' }).click()
  await expect(row(page, slug)).toBeVisible()
  await visitor.context().close()
})

test('@db two people who save at once both keep their words', async ({ page, browser }) => {
  const { id } = makeEvent()
  const address = `/dashboard/events/${id}/details`
  await openAs(page, address)
  const other = await (await browser.newContext()).newPage()
  await openAs(other, address)

  await field(page, 'Title').fill('My title')
  await field(page, 'Place').fill('Library')
  await field(other, 'Title').fill('Their title')
  await field(other, 'What people will do').fill('Their sentence.')
  await save(other).click()
  await expect(toast(other, 'Saved')).toBeVisible()

  await save(page).click()
  await expect(page.getByText('Somebody else saved this while you were writing')).toBeVisible()
  await expect(page.getByText('You both changed: title.')).toBeVisible()
  await expect(field(page, 'Title')).toHaveValue('My title')
  await expect(field(page, 'Place')).toHaveValue('Library')
  await expect(field(page, 'What people will do')).toHaveValue('Their sentence.')
  expect(sql(`select title from public.events where id = ${id}`)).toBe('Their title')

  await save(page).click()
  await expect(toast(page, 'Saved')).toBeVisible()
  await expect(page.getByText('Somebody else saved this')).toHaveCount(0)
  expect(sql(`select title, place, summary from public.events where id = ${id}`)).toBe(
    'My title|Library|Their sentence.',
  )
  await other.context().close()
})

test('@db half a text in a draft stays off the website when somebody else publishes it', async ({
  page,
}) => {
  const { id } = makeEvent({ set: { state: `'draft'` } })
  await openAs(page, `/dashboard/events/${id}/details`)
  await field(page, 'Title').fill('Half a title')
  sql(`update public.events set state = 'published' where id = ${id}`)
  await save(page).click()
  await expect(page.getByText('Somebody published this event in the meantime.')).toBeVisible()
  const now = () => sql(`select state, title from public.events where id = ${id}`)
  expect(now()).toBe('published|Made up event')
  await expect(page.getByRole('button', { name: 'Publish' })).toHaveCount(0)
  await expect(field(page, 'Title')).toHaveValue('Half a title')
  await save(page).click()
  await expect(toast(page, 'Saved')).toBeVisible()
  expect(now()).toBe('published|Half a title')
})

test('@db sign-up: a limit below the taken seats is refused, and "Close now" works at once', async ({
  page,
  browser,
}) => {
  const { id, slug } = makeEvent({ seats: 10 })
  for (let taken = 0; taken < 3; taken++) makePlace(id)
  await openAs(page, `/dashboard/events/${id}/registration`)
  await expect(page.getByText('3 of 10')).toBeVisible()

  const seats = page.getByLabel('People at most')
  await seats.fill('2')
  await save(page).click()
  await expect(seats).toHaveAttribute('aria-invalid', 'true')
  // One more person signs up while this page is open. The page does not know, the database does.
  makePlace(id)
  await seats.fill('3')
  await save(page).click()
  await expect(page.getByText('4 people have a seat already. Use 4 or more.')).toBeVisible()
  expect(sql(`select seat_limit from public.events where id = ${id}`)).toBe('10')
  await seats.fill('4')
  await save(page).click()
  await expect(page.getByText('4 of 4')).toBeVisible()
  await expect(page.getByText('Full', { exact: true }).first()).toBeVisible()

  const visitor = await (await browser.newContext()).newPage()
  await page.getByRole('button', { name: 'Close now' }).click()
  await expect(page.getByRole('button', { name: 'Open again' })).toBeVisible()
  await expect(async () => {
    await visitor.goto(`/events/${slug}`)
    await expect(visitor.getByText('Closed', { exact: true }).first()).toBeVisible({
      timeout: 1000,
    })
  }).toPass(onTheSite)
  await page.getByRole('button', { name: 'Open again' }).click()
  await expect(page.getByRole('button', { name: 'Close now' })).toBeVisible()

  // Looking at another choice loses nothing, and "Close now" is no conflict for this form.
  await page.getByText('A Google Form').click()
  await page.getByLabel('Google Form link').fill('https://example.com/form')
  await save(page).click()
  await expect(page.getByLabel('Google Form link')).toHaveAttribute('aria-invalid', 'true')
  await page.getByText('A form on our website').click()
  await expect(seats).toHaveValue('4')
  await seats.fill('')
  await save(page).click()
  await expect(page.getByText('4 people signed up. There is no limit.')).toBeVisible()
  await visitor.context().close()
})

test('@db an event is cancelled with a reason, and Enter sends nothing', async ({ page }) => {
  const { id, slug } = makeEvent()
  makePlace(id)
  await openAs(page, `/dashboard/events/${id}/details`)
  await page.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Cancel this event' }).click()
  const dialog = page.getByRole('dialog', { name: 'Cancel this event?' })
  await expect(dialog.getByText('1 person gets an email now')).toBeVisible()
  const cancel = dialog.getByRole('button', { name: 'Cancel the event' })
  await cancel.click()
  await expect(dialog.getByText('Fill this in.')).toBeVisible()
  await dialog.getByLabel('Why?').fill('The hall is flooded.')
  await dialog.getByLabel('Why?').press('Enter')
  await expect(dialog).toBeVisible()
  expect(sql(`select cancelled_at is null from public.events where id = ${id}`)).toBe('t')
  const { violations } = await new AxeBuilder({ page }).include('dialog[open]').analyze()
  expect(violations).toEqual([])
  if (process.env.LOOK)
    await page.screenshot({ path: `${process.env.LOOK}-${test.info().project.name}.png` })
  await cancel.click()
  await expect(toast(page, 'Cancelled. 1 person gets an email.')).toBeVisible()
  await page.goto(`/events/${slug}`)
  await expect(page.getByText('This event is cancelled')).toBeVisible()
  await expect(page.getByText('The hall is flooded.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save my seat' })).toBeHidden()
})

test('@db a copy moves all times to the new day', async ({ page }) => {
  const { id, slug } = makeEvent({
    set: { starts_at: `'2027-02-14 10:00+05:45'`, ends_at: `'2027-02-14 13:00+05:45'` },
  })
  sql(`insert into public.event_schedule (event_id, starts_at, title)
    values (${id}, '2027-02-14 11:30+05:45', 'Second part')`)
  await openAs(page, '/dashboard/events')
  await row(page, slug).getByRole('button', { name: /^More/ }).click()
  await page.getByRole('menuitem', { name: 'Copy to another day' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Title').fill(`Made up copy ${mine}`)
  await dialog.getByLabel('Date').fill('2027-04-02')
  await dialog.getByRole('button', { name: 'Copy' }).click()
  await expect(heading(page, `Made up copy ${mine}`)).toBeVisible()
  await expect(field(page, 'Date')).toHaveValue('2027-04-02')
  await expect(field(page, 'Starts').first()).toHaveValue('10:00')
  await expect(field(page, 'Starts').nth(1)).toHaveValue('11:30')
  await expect(page.getByRole('button', { name: 'Publish' })).toBeVisible()
  sql(`update public.events set slug = '${mine}-${tag()}' where title = 'Made up copy ${mine}'`)
})

test('@db the pages of an event stay closed for a writer, and an unknown event is a wrong turn', async ({
  page,
  browser,
}) => {
  const { id } = makeEvent({ set: { title: `'Secret plan ${mine}'`, state: `'draft'` } })
  await openSession(page.context(), await makePerson('writer'))
  for (const end of ['', '/new', `/${id}/details`, `/${id}/registration`, `/${id}/preview`]) {
    await page.goto(`/dashboard/events${end}`)
    await expect(heading(page, 'Not part of your role'), end).toBeVisible()
    expect(await page.content()).not.toContain('Secret plan')
  }
  const other = await (await browser.newContext()).newPage()
  await openAs(other, '/dashboard/events/999999999/details')
  await expect(heading(other, 'Wrong turn')).toBeVisible()
  await other.context().close()
})

test('@db the pages of an event can be used by everyone, and fit at 320 px with large text', async ({
  page,
}) => {
  test.slow()
  const { id } = makeEvent({ seats: 10 })
  await openSession(page.context(), await makePerson('maintainer'), true)
  const pages = [
    '',
    '?show=trash',
    '/new',
    `/${id}/details`,
    `/${id}/registration`,
    `/${id}/preview`,
  ]
  for (const end of pages) {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await page.goto(`/dashboard/events${end}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations, `${end} ${colorScheme}`).toEqual([])
    }
    const size = page.viewportSize()!
    await page.setViewportSize({ width: 320, height: 700 })
    await page.addStyleTag({ content: 'html { font-size: 200% }' })
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(over, `${end} is too wide`).toBeLessThanOrEqual(0)
    await page.setViewportSize(size)
  }
})
