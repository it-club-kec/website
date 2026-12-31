import { createHmac } from 'node:crypto'
import type { BrowserContext, Page } from '@playwright/test'
import { expect, test } from '../support/browser'
import {
  festivalEvent,
  makeChallenge,
  makeTeam,
  points,
  removeFromFestival,
  setFlag,
} from '../support/dristi'
import { address } from '../support/registrations'
import { sql, tag } from '../support/sql'

// Everything here writes into the made-up festival, so it needs a database that was filled in the last day.

const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { name })
const button = (page: Page, name: string) => page.getByRole('button', { name })

/** The same as in features/dristi/secrets.ts, which only the server can load. */
function hash(purpose: string, value: string) {
  process.loadEnvFile('.env.local')
  return createHmac('sha256', process.env.HASH_PEPPER!)
    .update(`${purpose}\n${value}`)
    .digest('base64url')
}
const letters = '23456789ABCDEFGHJKMNPQRSTVWXYZ'
const newCode = () =>
  Array.from({ length: 12 }, () => letters[Math.floor(Math.random() * letters.length)]).join('')

const names: string[] = []
const challenges: number[] = []
const newName = () => {
  const name = `Team ${tag()}`
  names.push(name)
  return name
}
test.afterAll(() => removeFromFestival(names, challenges))

function ctfTeam() {
  const code = newCode()
  return { code, ...makeTeam(festivalEvent('dristi-ctf'), hash('team-code', code), newName()) }
}
function puzzle(flag: string) {
  const challenge = makeChallenge(festivalEvent('dristi-ctf'))
  challenges.push(challenge.id)
  setFlag(challenge.id, hash(`flag:${challenge.id}`, flag))
  return challenge
}
/** Everything the browser asked for or kept, to look for something that must not be there. */
async function traces(page: Page, context: BrowserContext, asked: string[]) {
  const kept = await page.evaluate(() => [
    location.href,
    history.state,
    { ...localStorage },
    { ...sessionStorage },
  ])
  return JSON.stringify([kept, asked, await context.cookies()])
}

test('@db a team registers, gets its code once, and is known on this device only', async ({
  page,
  context,
  browser,
}) => {
  const name = newName()
  const asked: string[] = []
  page.on('request', (request) => asked.push(request.url()))
  await page.goto('/dristi/register?event=games')
  await page.getByLabel('Team name').fill(name)
  await page.getByLabel('Team leader’s name').fill('Test Leader')
  await page.getByLabel('Team leader’s college email').fill(address())
  await page.getByLabel('Who else is in the team?').fill('Second Person\nThird Person')
  await button(page, 'Register').click()
  await expect(page.getByText('Tick this box to go on.')).toBeVisible()
  await expect(page.getByLabel('Team name')).toHaveValue(name)
  await page.getByRole('checkbox', { name: /rules/ }).check()
  await button(page, 'Register').click()

  await expect(heading(page, 'Your team is in')).toBeFocused()
  const code = (await page.getByText(/^[0-9A-Z]{4}(-[0-9A-Z]{4}){2}$/).textContent())!
  expect(sql(`select people from public.teams where name = '${name}'`)).toBe('3')
  const kept = await traces(page, context, asked)
  expect(kept).not.toContain(code)
  expect(kept).not.toContain(code.replaceAll('-', ''))
  const cookie = (await context.cookies()).find(({ name: key }) => key === 'dristi-games')
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/dristi' })

  await page.getByRole('link', { name: 'See the board' }).click()
  await expect(page).toHaveURL('/dristi/games')
  await expect(page.getByRole('region', { name: 'Your team' })).toContainText(name)
  await page.goto('/dristi/register?event=games')
  await expect(page.getByLabel('Team name')).toHaveValue('')
  await expect(page.getByText(code)).toHaveCount(0)

  // A second device, with the code as people type it.
  const other = await (await browser.newContext()).newPage()
  await other.clock.install({ time: Date.now() + 26 * 3_600_000 })
  await other.goto('/dristi/games')
  await button(other, 'Enter team code').click()
  await other.getByLabel('Team code').fill(code.toLowerCase().replaceAll('-', ' '))
  await button(other, 'Show my team').click()
  const own = other.getByRole('region', { name: 'Your team' })
  await expect(own).toContainText(name)
  await other.reload()
  await expect(own).toContainText(name)
  await button(other, 'Not your team?').click()
  await expect(button(other, 'Enter team code')).toBeVisible()
  await other.reload()
  await expect(button(other, 'Enter team code')).toBeVisible()
})

test('@db a taken team name says so at the field and loses nothing', async ({ page }) => {
  const name = newName()
  makeTeam(festivalEvent('dristi-games'), hash('team-code', newCode()), name)
  await page.goto('/dristi/register')
  await page.getByLabel('Team name').fill(name.toUpperCase())
  await page.getByLabel('Team leader’s name').fill('Test Leader')
  const email = address()
  await page.getByLabel('Team leader’s college email').fill(email)
  await page.getByRole('checkbox', { name: /rules/ }).check()
  await button(page, 'Register').click()
  await expect(page.getByText('This name is taken. Choose another one.')).toBeVisible()
  await expect(page.getByLabel('Team leader’s college email')).toHaveValue(email)
})

test('@db a wrong flag, then the right one, and the flag stays nowhere', async ({
  page,
  context,
}) => {
  const flag = `KEC{made_up_${tag()}}`
  const team = ctfTeam()
  const { id, slug } = puzzle(flag)
  const asked: string[] = []
  page.on('request', (request) => asked.push(request.url()))
  await page.goto(`/dristi/ctf/${slug}`)
  await page.getByLabel('Team code').fill(team.code)
  await page.getByLabel('Flag').fill('KEC{not_this}')
  await page.getByLabel('Flag').press('Enter')
  await expect(page.getByText('This is not the flag. Look again.')).toBeVisible()
  expect(points(team.id)).toBe(0)

  await page.getByLabel('Flag').fill(`  ${flag} `)
  await button(page, 'Submit flag').click()
  await expect(heading(page, 'Flag found')).toBeFocused()
  await expect(
    page.getByText(/^100 points for your team\. You are now in place \d+\.$/),
  ).toBeVisible()
  expect(points(team.id)).toBe(100)
  expect(await traces(page, context, asked)).not.toContain(flag)
  expect(await page.content()).not.toContain(flag)

  // The same team on a second device, that has an older page open.
  await context.clearCookies()
  await page.evaluate(() => localStorage.clear())
  await page.route('/api/live/ctf', (route) => route.fulfill({ json: null }))
  await page.goto(`/dristi/ctf/${slug}`)
  await page.getByLabel('Team code').fill(team.code)
  await page.getByLabel('Flag').fill(flag)
  await button(page, 'Submit flag').click()
  await expect(page.getByText('Your team solved this. Each flag counts once.')).toBeVisible()
  expect(points(team.id)).toBe(100)
  expect(sql(`select count(*) from public.solves where challenge_id = ${id}`)).toBe('1')
})

test('@db after six tries in a minute the team has to wait', async ({ page }) => {
  const team = ctfTeam()
  const { slug } = puzzle(`KEC{${tag()}}`)
  await page.goto(`/dristi/ctf/${slug}`)
  await page.getByLabel('Team code').fill(team.code)
  for (let tries = 1; tries <= 6; tries++) {
    await page.getByLabel('Flag').fill(`KEC{wrong_${tries}}`)
    const answer = page.waitForResponse((response) => response.request().method() === 'POST')
    await button(page, 'Submit flag').click()
    await (await answer).finished()
    await expect(button(page, 'Submit flag')).toBeEnabled()
  }
  await page.getByLabel('Flag').fill('KEC{wrong_7}')
  await button(page, 'Submit flag').click()
  await expect(page.getByText('Your team can try six times a minute. Wait a moment.')).toBeVisible()
  await expect(page.getByLabel('Flag')).toHaveValue('KEC{wrong_7}')
})

test('@db a blocked team is asked for its code again', async ({ page }) => {
  const team = ctfTeam()
  const { slug } = puzzle(`KEC{${tag()}}`)
  await page.goto('/dristi/ctf')
  await button(page, 'Enter team code').click()
  await page.getByLabel('Team code').fill(team.code)
  await button(page, 'Show my team').click()
  await expect(page.getByRole('region', { name: 'Your team' })).toContainText(team.name)
  await page.goto(`/dristi/ctf/${slug}`)
  await expect(page.getByLabel('Team code')).toHaveCount(0)
  sql(`update public.teams set blocked = true where id = ${team.id}`)
  await page.getByLabel('Flag').fill('KEC{anything}')
  await button(page, 'Submit flag').click()
  await expect(page.getByText('Enter your team code first.')).toBeVisible()
  await expect(page.getByLabel('Team code')).toBeVisible()
})
