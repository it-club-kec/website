import { randomBytes } from 'node:crypto'
import type { Page } from '@playwright/test'
import { makePerson, removePeople } from '../support/accounts'
import { makeArena } from '../support/arenas'
import { expect, test } from '../support/browser'
import { makeTeam, points, removeTeams } from '../support/dristi'
import { removeMine } from '../support/registrations'
import { everyoneCanUse, field, passesAxe, toast } from '../support/scores-pages'
import { openSession } from '../support/sessions'
import { sql } from '../support/sql'

test.afterAll(() => {
  removeTeams()
  removeMine()
  removePeople()
})

const someTeam = (event: number, name: string) =>
  makeTeam(event, randomBytes(32).toString('base64url'), name).id

function makeMatch(event: number, round: number, slot: number, teams: (number | null)[]) {
  const [one, two] = teams.map((id) => id ?? 'null')
  return Number(
    sql(`insert into public.matches (event_id, game, round, slot, team1_id, team2_id)
      values (${event}, 'Chess', ${round}, ${slot}, ${one}, ${two}) returning id`),
  )
}
const box = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const press = (page: Page, name: string) =>
  page.getByRole('dialog').getByRole('button', { name, exact: true }).click()

test('@db plan a game, play it to the end and correct a result', async ({ page }) => {
  test.slow()
  const { id } = makeArena('games')
  const teams = ['Alpha', 'Beta', 'Gamma'].map((name) => ({ name, id: someTeam(id, name) }))
  await openSession(page.context(), await makePerson('maintainer'), true)
  await page.goto(`/dashboard/dristi/${id}/matches`)
  await page.getByRole('button', { name: 'Plan a game' }).click()
  await passesAxe(page, 'plan')
  await field(page, 'Game').fill('Chess')
  await press(page, 'No team')
  await press(page, 'Draw the matches')
  await expect(page.getByText('Choose two teams or more.')).toBeVisible()
  await press(page, 'All teams')
  await field(page, 'First match').fill('2030-01-12T10:00')
  await press(page, 'Draw the matches')
  await expect(toast(page, 'The matches are planned')).toBeVisible()

  // Three teams, so one waits in the final.
  const first = box(page, 'Now and next').getByRole('listitem')
  await expect(first).toHaveCount(1)
  await first.getByRole('button', { name: /^Result/ }).click()
  const scores = page.getByRole('dialog').getByRole('spinbutton')
  await passesAxe(page, 'result')
  await press(page, 'Finished')
  await expect(page.getByText('Somebody has to win.')).toBeVisible()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^One more/ })
    .first()
    .click()
  await expect(scores.first()).toHaveValue('1')
  await press(page, 'Still playing')
  await expect(first.getByText('Live')).toBeVisible()
  await first.getByRole('button', { name: /^Result/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Finished' }).dblclick()
  // "Saved" may still be the one of the step before.
  await expect.poll(() => teams.map((team) => points(team.id)).toSorted()).toEqual([0, 0, 3])

  // Enter, or Go on a phone, means finished, also when there is a result to take away.
  const early = box(page, 'Chess').getByRole('listitem').first()
  await early.getByRole('button', { name: /^Correct/ }).click()
  await scores.first().fill('6')
  await scores.first().press('Enter')
  await expect(toast(page, /^Saved: .* 6, .* 0$/)).toBeVisible()
  await expect(early.getByText('Finished')).toBeVisible()

  const final = box(page, 'Chess').getByRole('listitem').last()
  await final.getByRole('button', { name: /^Result/ }).click()
  await scores.last().fill('4')
  await press(page, 'Finished')
  await expect(final.getByText('Finished')).toBeVisible()

  // The first match was wrong: the other team belongs in the final, which was played already.
  await early.getByRole('button', { name: /^Correct/ }).click()
  await scores.last().fill('9')
  await press(page, 'Finished')
  await expect(page.getByText('The next match has started already')).toBeVisible()
  await expect(final.getByText('Finished')).toBeVisible()
  await press(page, 'Change it anyway')
  await expect(final.getByText('Finished')).toBeHidden()
  await expect(final.getByRole('button', { name: /^Result/ })).toBeVisible()
  expect(teams.map((team) => points(team.id)).toSorted()).toEqual([0, 0, 3])
})

test('@db the second person hears that somebody saved first', async ({ page, browser }) => {
  const { id } = makeArena('games')
  const [one, two] = [someTeam(id, 'Alpha'), someTeam(id, 'Beta')]
  makeMatch(id, 1, 1, [one, two])
  const address = `/dashboard/dristi/${id}/matches`
  await openSession(page.context(), await makePerson('maintainer'), true)
  await page.goto(address)
  const other = await (await browser.newContext()).newPage()
  await openSession(other.context(), await makePerson('maintainer'), true)
  await other.goto(address)

  for (const [who, team] of [
    [page, 'Alpha'],
    [other, 'Beta'],
  ] as const) {
    await who
      .getByRole('button', { name: /^Result/ })
      .first()
      .click()
    await field(who, team).fill('3')
    await press(who, 'Finished')
  }
  await expect(other.getByText('Somebody else saved this match first')).toBeVisible()
  await expect(other.getByRole('dialog')).toContainText('Alpha 3, Beta 0, finished')
  await passesAxe(other, 'somebody else saved first')
  expect([points(one), points(two)]).toEqual([3, 0])
  await press(other, 'Finished')
  await expect(toast(other, 'Saved: Alpha 0, Beta 3')).toBeVisible()
  expect([points(one), points(two)]).toEqual([0, 3])
  await other.context().close()
})

test('@db the time and the teams of a match change, and a game goes away', async ({ page }) => {
  const { id } = makeArena('games')
  const [one, two, three] = ['Alpha', 'Beta', 'Gamma'].map((name) => someTeam(id, name))
  makeMatch(id, 1, 2, [one!, two!])
  makeMatch(id, 2, 1, [null, null])
  await openSession(page.context(), await makePerson('maintainer'), true)
  await page.goto(`/dashboard/dristi/${id}/matches`)
  await page.getByRole('button', { name: /^Change time and teams.*To be decided/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('The winner of an earlier match')
  await field(page, 'First team').selectOption({ value: String(one) })
  await press(page, 'Save')
  await expect(page.getByText('This team has another match in this game.')).toBeVisible()
  await field(page, 'First team').selectOption({ value: String(three) })
  await field(page, 'Starts').fill('2030-01-12T18:30')
  await press(page, 'Save')
  await expect(page.getByText('12 January, 18:30')).toBeVisible()
  await page.getByRole('button', { name: 'Remove the matches of Chess' }).click()
  await press(page, 'Remove')
  await expect(page.getByRole('heading', { name: 'No matches yet' })).toBeVisible()
})

test('@db the matches work for everyone', async ({ page }) => {
  const { id } = makeArena('games')
  const [one, two] = [someTeam(id, 'Averyveryveryverylongteamnamewithoutgap'), someTeam(id, 'Beta')]
  makeMatch(id, 1, 1, [one, two])
  makeMatch(id, 1, 2, [null, null])
  await openSession(page.context(), await makePerson('maintainer'), true)
  await everyoneCanUse(page, [`/dashboard/dristi/${id}/matches`])
  const size = page.viewportSize()!
  await page.setViewportSize({ width: 320, height: 700 })
  await page.addStyleTag({ content: 'html { font-size: 200% }' })
  for (const name of [/^Result/, 'Plan a game']) {
    await page.getByRole('button', { name }).first().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    expect(
      await dialog.evaluate((element) => element.scrollWidth - element.clientWidth),
      String(name),
    ).toBeLessThanOrEqual(0)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  }
  await page.setViewportSize(size)
})
