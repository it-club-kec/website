import AxeBuilder from '@axe-core/playwright'
import type { Browser, BrowserContextOptions, Page } from '@playwright/test'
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

/** A drawn head and shoulders on a busy wall. Nobody real. */
const portrait = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200">
  <defs><pattern id="w" width="90" height="60" patternUnits="userSpaceOnUse">
    <path fill="#8fa9b8" d="M0 0h90v60H0z"/><path stroke="#6d8796" stroke-width="4" d="M0 0h90M45 0v60"/></pattern></defs>
  <path fill="url(#w)" d="M0 0h900v1200H0z"/>
  <path fill="#24407a" d="M130 1200c0-260 120-360 320-360s320 100 320 360z"/>
  <path fill="#b57a55" d="M385 700h130v170c-40 45-90 45-130 0z"/>
  <ellipse cx="450" cy="560" rx="165" ry="215" fill="#c98d66"/>
  <path fill="#1d1512" d="M275 560c-30-240 90-300 180-300s205 70 170 300c-20-120-80-160-175-160s-150 40-175 160z"/>
  <path stroke="#1d1512" stroke-width="12" stroke-linecap="round" d="M365 550h40M495 550h40"/>
  <path fill="none" stroke="#7c3b2e" stroke-width="10" stroke-linecap="round" d="M400 675q50 40 100 0"/>
</svg>`
async function asPhoto() {
  const { default: sharp } = await import('sharp')
  return {
    name: 'photo.jpg',
    mimeType: 'image/jpeg',
    buffer: await sharp(Buffer.from(portrait)).jpeg({ quality: 90 }).toBuffer(),
  }
}

function makeYear(name: string) {
  const slug = team.year()
  const year = sql(
    `insert into public.club_years (slug, state) values ('${slug}', 'published') returning id`,
  )
  const id = sql(`insert into public.people (name) values ('${team.name(name)}') returning id`)
  sql(`insert into public.year_members (year_id, person_id, title, team_group)
    values (${year}, ${id}, '${team.title}', 'Test group')`)
  return { slug, id, name: team.name(name) }
}

async function asAdmin(browser: Browser, path: string, options?: BrowserContextOptions) {
  const context = await browser.newContext(options)
  await openSession(context, await makePerson('admin'), true)
  const page = await context.newPage()
  await page.goto(path)
  return page
}

const dialogOf = (page: Page) => page.getByRole('dialog', { name: 'Real photo' })
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).filter({ visible: true })

async function noProblems(page: Page) {
  // A button that just came on is still changing its color.
  await page.evaluate(() => Promise.allSettled(document.getAnimations().map((one) => one.finished)))
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`)).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`@db a photo shows on the site as it was uploaded, ${colorScheme}`, async ({ browser }) => {
    const { slug, id, name } = makeYear('Ishani')
    const page = await asAdmin(browser, `/dashboard/team/${id}`, {
      colorScheme,
      ...(colorScheme === 'dark' && { viewport: { width: 320, height: 700 } }),
    })
    const problems: string[] = []
    page.on('console', (message) => message.type() === 'error' && problems.push(message.text()))

    await button(page, 'Add a real photo').click()
    await noProblems(page)
    await dialogOf(page)
      .getByLabel('Choose or drop a photo')
      .setInputFiles(await asPhoto())
    await dialogOf(page).getByRole('slider', { name: 'Up and down' }).focus()
    await page.keyboard.press('ArrowLeft')
    await noProblems(page)
    await button(page, 'Save the photo').click()
    await expect(page.getByText('The photo is saved')).toBeVisible()
    await expect(page.getByAltText(`Photo of ${name}`).first()).toBeVisible()
    await noProblems(page)
    expect(problems).toEqual([])

    await page.goto(`/dashboard/team?year=${slug}`)
    await expect(page.getByText(/background/i)).toHaveCount(0)
    await noProblems(page)

    const visitor = await (await browser.newContext({ colorScheme })).newPage()
    const show = visitor.getByRole('button', { name: `Show the photo of ${name}` })
    await expect(async () => {
      await visitor.goto(`/team/${slug}`)
      await expect(show).toBeVisible({ timeout: 500 })
    }).toPass({ timeout: 15_000 })
    const photo = visitor.getByAltText(`Photo of ${name}`)
    await show.scrollIntoViewIfNeeded()
    const hint = visitor.getByText(/(hover|tap) me|over here|real me|who I am/i)
    await expect(hint).toBeVisible({ timeout: 10_000 })
    await noProblems(visitor)
    const before = await show.boundingBox()
    await show.hover()
    await expect(photo).toHaveAttribute('aria-hidden', 'false')
    await expect(hint).toHaveCount(0)
    expect(await photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(640)
    expect(await show.boundingBox()).toEqual(before)
    await noProblems(visitor)
    await visitor.mouse.move(0, 0)
    await expect(photo).toHaveAttribute('aria-hidden', 'true')
    await show.focus()
    await visitor.keyboard.press('Tab')
    await visitor.keyboard.press('Shift+Tab')
    await expect(photo).toHaveAttribute('aria-hidden', 'false')
  })
}

test('@db a finger switches the photo on and off, also at 320 and with less motion', async ({
  browser,
}) => {
  const { slug, id, name } = makeYear('Jeevan')
  const page = await asAdmin(browser, `/dashboard/team/${id}`)
  await button(page, 'Add a real photo').click()
  await dialogOf(page)
    .getByLabel('Choose or drop a photo')
    .setInputFiles(await asPhoto())
  await button(page, 'Save the photo').click()
  await expect(page.getByText('The photo is saved')).toBeVisible()

  const phone = await browser.newContext({
    viewport: { width: 320, height: 640 },
    hasTouch: true,
    isMobile: test.info().project.use.browserName !== 'firefox',
    reducedMotion: 'reduce',
  })
  const visitor = await phone.newPage()
  const show = visitor.getByRole('button', { name: `Show the photo of ${name}` })
  await expect(async () => {
    await visitor.goto(`/team/${slug}`)
    await expect(show).toBeVisible({ timeout: 500 })
  }).toPass({ timeout: 15_000 })
  const box = await show.boundingBox()
  expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44)
  const photo = visitor.getByAltText(`Photo of ${name}`)
  await show.tap()
  await expect(photo).toHaveAttribute('aria-hidden', 'false')
  await expect(photo).toHaveCSS('scale', 'none')
  await noProblems(visitor)
  await show.tap()
  await expect(photo).toHaveAttribute('aria-hidden', 'true')

  await page.goto(`/dashboard/team/${id}`)
  await button(page, 'Remove photo').click()
  await button(page, 'Remove now').click()
  await expect(page.getByText('The photo is gone')).toBeVisible()
  await expect(button(page, 'Add a real photo')).toBeVisible()
})

test('@db a new person comes with their photo', async ({ browser }) => {
  const { slug } = makeYear('Kiran')
  const page = await asAdmin(browser, `/dashboard/team/new?year=${slug}`)
  const name = team.name('Lila')
  await page.getByLabel('Name', { exact: true }).fill(name)
  await page.getByLabel('Role').fill(team.title)
  await page.getByLabel('Group', { exact: true }).fill('Test group')
  await button(page, 'Add a real photo').click()
  await dialogOf(page)
    .getByLabel('Choose or drop a photo')
    .setInputFiles(await asPhoto())
  await button(page, 'Save the photo').click()
  await expect(page.getByText('Not saved yet')).toBeVisible()
  await button(page, 'Add to the team').click()
  await expect(page.getByText(`${name} is on the team`)).toBeVisible()
  await expect(page.getByRole('button', { name: `Show the photo of ${name}` })).toBeVisible()
})
