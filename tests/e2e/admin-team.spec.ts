import type { Browser, Page } from '@playwright/test'
import { yearName } from '../../src/features/people/year-name'
import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { openSession } from '../support/sessions'
import { sql } from '../support/sql'
import { madeUpTeam } from '../support/team'

const team = madeUpTeam()
test.afterAll(() => {
  team.remove()
  removePeople()
})

const seen = { visible: true } as const
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name }).filter(seen)

async function asAdmin(browser: Browser, path: string) {
  const context = await browser.newContext()
  await openSession(context, await makePerson('admin'), true)
  const page = await context.newPage()
  await page.goto(path)
  return page
}

/** A year with these people, made by hand in the database. */
function makeYear(state: 'draft' | 'published', people: string[]) {
  const slug = team.year()
  const id = sql(
    `insert into public.club_years (slug, state) values ('${slug}', '${state}') returning id`,
  )
  const ids = people.map((name, index) => {
    const person = sql(
      `insert into public.people (name) values ('${team.name(name)}') returning id`,
    )
    sql(`insert into public.year_members (year_id, person_id, title, team_group, sort_order)
      values (${id}, ${person}, '${team.title}', 'Test group', ${index + 1})`)
    return person
  })
  return { slug, ids, name: yearName(slug) }
}

/** The page may show the old version once, while the new one is made. */
const soon = (page: Page, path: string, look: () => Promise<void>) =>
  expect(async () => {
    await page.goto(path)
    await look()
  }).toPass({ timeout: 15_000 })

test('@db a new year from the last one, on the site, and off again', async ({ browser }) => {
  const last = makeYear('published', ['Asha', 'Bina'])
  const next = team.year()
  const page = await asAdmin(browser, `/dashboard/team?year=${last.slug}`)
  const visitor = await (await browser.newContext()).newPage()

  await button(page, 'Add a year').click()
  const dialog = page.getByRole('dialog', { name: 'Add a year' })
  const year = dialog.getByLabel('Year')
  await expect(year.locator('option').first()).toHaveText(/, the next one$/)
  await expect(dialog.getByLabel('Start with')).not.toHaveValue('')
  await year.selectOption(next)
  await expect(dialog.getByLabel('Start with'), 'an older team starts empty').toHaveValue('')
  await dialog.getByLabel('Start with').selectOption({ label: `The team of ${last.name}` })
  await button(page, 'Add as a draft').click()
  await expect(page).toHaveURL(new RegExp(`year=${next}$`))
  await expect(page.getByRole('heading', { name: team.name('Asha') })).toBeVisible()
  await expect(page.getByText('Visitors do not see this year.')).toBeVisible()
  expect((await visitor.goto(`/team/${next}`))?.status()).toBe(404)

  await button(page, 'Put on the site').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Put on the site' }).click()
  await expect(page.getByText(`This is the page /team/${next}.`)).toBeVisible()
  await soon(visitor, `/team/${next}`, async () =>
    expect(visitor.getByRole('heading', { name: team.name('Bina') })).toBeVisible({ timeout: 500 }),
  )
  await expect(async () => {
    expect(await (await visitor.request.get('/sitemap.xml')).text()).toContain(`/team/${next}<`)
  }).toPass()

  await button(page, `More for ${yearName(next)}`).click()
  await page.getByRole('menuitem', { name: 'Take off the site' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Take off the site' }).click()
  await expect(page.getByText('Visitors do not see this year.')).toBeVisible()
  await soon(visitor, `/team/${next}`, async () =>
    expect(visitor.getByRole('heading', { name: team.name('Bina') })).toHaveCount(0, {
      timeout: 500,
    }),
  )
  await button(page, /^More for/).click()
  await page.getByRole('menuitem', { name: 'Delete this draft' }).click()
  await button(page, 'Delete the draft').click()
  await expect(page.getByText(/^The draft .* is deleted$/)).toBeVisible()
  expect(sql(`select count(*) from public.club_years where slug = '${next}'`)).toBe('0')
})

test('@db add a person, then take the person down', async ({ browser }) => {
  const year = makeYear('published', ['Chandra'])
  const page = await asAdmin(browser, `/dashboard/team?year=${year.slug}`)
  const visitor = await (await browser.newContext()).newPage()
  const name = team.name('Deepa')

  await page.getByRole('link', { name: 'Add a person' }).click()
  await page.getByLabel('Name', { exact: true }).fill(name)
  await page.getByText('Eyelashes').click()
  await button(page, 'Add to the team').click()
  await expect(page.getByText('Fill this in.').first()).toBeVisible()
  await expect(page.getByLabel('Role')).toBeFocused()
  await page.getByLabel('Role').fill(team.title)
  await page.getByLabel('Group', { exact: true }).fill('Test group')
  await page.getByLabel('GitHub').fill('https://evil.example/deepa')
  await button(page, 'Add to the team').click()
  await expect(
    page.getByText('Write the address of the profile, like github.com/name.'),
  ).toBeVisible()
  await page.getByLabel('GitHub').fill('github.com/made-up')
  await button(page, 'Add to the team').click()
  await expect(page.getByText(`${name} is on the team`)).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`year=${year.slug}$`))
  await soon(visitor, `/team/${year.slug}`, () =>
    expect(visitor.getByRole('heading', { name })).toBeVisible({ timeout: 500 }),
  )

  await page.getByRole('link', { name, exact: true }).click()
  await button(page, 'Remove').first().click()
  await expect(page.getByRole('radio', { name: 'The whole person' })).toBeChecked()
  await button(page, 'Remove now').click()
  await expect(page).toHaveURL(/\/dashboard\/team$/)
  await soon(visitor, `/team/${year.slug}`, () =>
    expect(visitor.getByRole('heading', { name })).toHaveCount(0, { timeout: 500 }),
  )
})

test('@db the order changes with the keyboard and shows on the site', async ({ browser }) => {
  const year = makeYear('published', ['Eka', 'Falgun', 'Gita'])
  const page = await asAdmin(browser, `/dashboard/team?year=${year.slug}`)
  await page.getByRole('link', { name: 'Change the order' }).click()
  const up = button(page, `Move ${team.name('Gita')} up`)
  await up.focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expect(up).toBeFocused()
  await expect(page.getByRole('status').filter({ hasText: 'is number 1 of 3' })).toHaveCount(1)
  await page
    .getByRole('link', { name: 'Notices' })
    .or(page.getByRole('link', { name: 'Media' }))
    .first()
    .focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Leave without saving?' })).toBeVisible()
  await button(page, 'Stay here').click()
  await button(page, 'Save').click()
  await expect(page).toHaveURL(new RegExp(`year=${year.slug}$`))
  await soon(page, `/team/${year.slug}`, () =>
    expect(page.getByRole('heading', { level: 3 })).toHaveText(
      ['Gita', 'Eka', 'Falgun'].map(team.name),
      { timeout: 500 },
    ),
  )
})

test('@db two admins edit one person and no word is lost', async ({ browser }) => {
  const { ids } = makeYear('draft', ['Hari'])
  const path = `/dashboard/team/${ids[0]}`
  const [one, two] = [await asAdmin(browser, path), await asAdmin(browser, path)]
  await one.getByLabel('Quote').fill('From the first')
  await two.getByLabel('Quote').fill('From the second')
  await two.getByLabel('GitHub').fill('made-up')
  await button(one, 'Add a year').click()
  await expect(one.getByLabel('Role')).toHaveCount(2)
  await one.getByLabel('Role').last().fill(team.title)
  await button(one, 'Save').click()
  await expect(one.getByText('Saved', { exact: true })).toBeVisible()

  await button(two, 'Save').click()
  await expect(two.getByText('Somebody else saved this while you were writing')).toBeVisible()
  await expect(two.getByText('You both changed: quote.')).toBeVisible()
  await expect(two.getByLabel('Quote')).toHaveValue('From the second')
  await expect(two.getByLabel('Role')).toHaveCount(2)
  await button(two, 'Save').click()
  await expect(two.getByText('Saved', { exact: true })).toBeVisible()
  expect(
    sql(`select quote, github_url, (select count(*) from public.year_members where person_id = p.id)
      from public.people p where id = ${ids[0]}`),
  ).toBe('From the second|https://github.com/made-up|2')
})
