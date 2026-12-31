import { randomBytes } from 'node:crypto'
import type { Page } from '@playwright/test'
import { makePerson, removePeople } from '../support/accounts'
import { makeArena } from '../support/arenas'
import { expect, test } from '../support/browser'
import { makeTeam, points, removeTeams } from '../support/dristi'
import { mine, removeMine } from '../support/registrations'
import { everyoneCanUse, field, passesAxe, toast } from '../support/scores-pages'
import { openSession } from '../support/sessions'
import { sql, tag } from '../support/sql'

test.afterAll(() => {
  removeTeams()
  removeMine()
  removePeople()
})

const someTeam = (event: number, name = `Team ${tag()}`) =>
  makeTeam(event, randomBytes(32).toString('base64url'), name)
const linesIn = (team: number) =>
  Number(sql(`select count(*) from public.score_entries where team_id = ${team}`))

async function type(page: Page, amount: string, reason: string) {
  await field(page, 'Points').fill(amount)
  await field(page, 'Reason').fill(reason)
}
const save = (page: Page) => page.getByRole('button', { name: 'Save the points' })

test('@db points with a double press, the same line again and Undo', async ({ page }) => {
  test.slow()
  const { id } = makeArena('ctf')
  const team = someTeam(id, 'Alpha Made Up')
  await openSession(page.context(), await makePerson('maintainer'), true)
  await page.goto(`/dashboard/dristi/${id}`)
  const give = page.getByRole('button', { name: 'Give points to Alpha Made Up' })
  await give.click()
  await passesAxe(page, 'dialog')
  await type(page, '50', 'Best demo')
  await save(page).dblclick()
  await expect(toast(page, 'Saved: 50 points for Alpha Made Up')).toBeVisible()
  await expect(give).toBeFocused()
  expect(points(team.id)).toBe(50)

  await give.click()
  await type(page, '20', 'Clean code')
  await save(page).click()
  await expect(toast(page, 'Saved: 20 points')).toBeVisible()

  await give.click()
  await type(page, '20', 'Clean code')
  await save(page).click()
  await expect(page.getByText('The same line was saved a moment ago')).toBeVisible()
  expect(points(team.id)).toBe(70)
  await field(page, 'Points').fill('21')
  await expect(page.getByText('The same line was saved a moment ago')).toBeHidden()
  await field(page, 'Points').fill('20')
  await save(page).click()
  await page.getByRole('button', { name: 'Add it a second time' }).click()
  await expect(toast(page, 'Saved: 20 points')).toBeVisible()
  expect(points(team.id)).toBe(90)

  await page.getByRole('button', { name: 'Take points from Alpha Made Up' }).click()
  await expect(page.getByRole('radio', { name: 'Take points away' })).toBeChecked()
  await type(page, '5', 'Late')
  await save(page).click()
  await expect(toast(page, '5 points less for')).toBeVisible()
  expect(points(team.id)).toBe(85)

  const latest = page.getByRole('region', { name: 'Latest points' })
  await latest.getByRole('button', { name: /^Undo \+50/ }).click()
  await page.getByRole('button', { name: 'Undo the points' }).click()
  await expect(latest.getByText('Undone', { exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'What visitors see' })).toContainText('35')
  expect(points(team.id)).toBe(35)
  expect(linesIn(team.id)).toBe(5)
})

test('@db points count once when the answer of the server is lost', async ({ browser }) => {
  const { id } = makeArena('ctf')
  const team = someTeam(id, 'Gamma Made Up')
  // A page of its own, because a lost answer is an error in the console.
  const context = await browser.newContext()
  await openSession(context, await makePerson('maintainer'), true)
  const page = await context.newPage()
  await page.goto(`/dashboard/dristi/${id}`)
  const give = page.getByRole('button', { name: 'Give points to Gamma Made Up' })
  await page.route('**/dashboard/dristi/**', async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    await route.fetch()
    await route.abort()
  })
  await give.click()
  await type(page, '20', 'Clean code')
  await save(page).click()
  await expect(page.getByText('We could not reach the site')).toBeVisible()
  await page.unrouteAll()
  expect(points(team.id)).toBe(20)
  await page.getByRole('button', { name: 'Cancel' }).click()
  await give.click()
  await type(page, '20', 'Clean code')
  await save(page).click()
  await expect(toast(page, 'It counts once')).toBeVisible()
  expect(points(team.id)).toBe(20)
  await context.close()
})

test('@db an organizer connects the repository of a team', async ({ page }) => {
  const { id } = makeArena('hackathon')
  const team = someTeam(id, 'Beta Made Up')
  await openSession(page.context(), await makePerson('maintainer'), true)
  await page.goto(`/dashboard/dristi/${id}/repositories`)
  await page.getByRole('button', { name: 'Connect the repository of Beta Made Up' }).click()
  await field(page, 'Link of the repository').fill('https://gitlab.com/made/up')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Use the link of the repository')).toBeVisible()
  await field(page, 'Link of the repository').fill(`https://github.com/${mine}/beta.git`)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('No message yet').first()).toBeVisible()
  await page.getByRole('link', { name: 'Beta Made Up' }).click()
  const box = page.getByRole('region', { name: 'Repository' })
  await expect(box.getByRole('link')).toHaveAttribute('href', `https://github.com/${mine}/beta`)
  sql(`select public.github_push('${mine}-beta', ${1e12 + team.id}, '${mine}/beta',
    '[{"sha": "${'d'.repeat(40)}", "message": "First commit", "files": 1}]')`)
  await page.reload()
  await expect(box).toContainText('Messages arrive')
  await expect(box).toContainText('First commit')
})

test('@db the pages with points work for everyone', async ({ page }) => {
  const { id } = makeArena('hackathon')
  const team = someTeam(id, 'Averyveryveryverylongteamnamewithoutgap')
  someTeam(id)
  sql(`insert into public.score_entries (team_id, points, reason, request_id)
    values (${team.id}, 9000, 'A made up reason', gen_random_uuid())`)
  sql(`insert into public.repositories (team_id, full_name)
    values (${team.id}, '${mine}/averyveryveryverylongrepositoryname')`)
  await openSession(page.context(), await makePerson('maintainer'), true)
  const home = `/dashboard/dristi/${id}`
  await everyoneCanUse(page, [home, `${home}/teams/${team.id}`, `${home}/repositories`])
})
