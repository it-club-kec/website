import { randomBytes } from 'node:crypto'
import { makePerson, removePeople } from '../support/accounts'
import { makeArena } from '../support/arenas'
import { expect, test } from '../support/browser'
import { makeTeam, removeTeams } from '../support/dristi'
import { removeMine } from '../support/registrations'
import { everyoneCanUse, field, passesAxe, toast } from '../support/scores-pages'
import { openSession } from '../support/sessions'

test.afterAll(() => {
  removeTeams()
  removeMine()
  removePeople()
})

const someTeam = (event: number, name: string) =>
  makeTeam(event, randomBytes(32).toString('base64url'), name)

test('@db an organizer adds a late team and gives it the code', async ({ page }) => {
  const { id } = makeArena('ctf', { teamSize: 3 })
  await openSession(page.context(), await makePerson('maintainer'), true)
  await page.goto(`/dashboard/dristi/${id}`)
  await expect(page.getByRole('heading', { name: 'No teams yet' })).toBeVisible()
  await page.getByRole('button', { name: 'Add a team' }).click()
  await passesAxe(page, 'dialog')
  await field(page, 'Team name').fill('Made Up Bytes')
  await field(page, 'Team leader’s name').fill('Test Leader')
  await field(page, 'Who else is in the team?').fill('One Person\nTwo Person\nThree Person')
  await page.getByRole('button', { name: 'Add the team' }).click()
  await expect(page.getByText('These are more people than one team can have')).toBeVisible()
  await field(page, 'Who else is in the team?').fill('One Person')
  await page.getByRole('button', { name: 'Add the team' }).click()

  const code = page.getByRole('region', { name: 'New code of Made Up Bytes' })
  await expect(code).toContainText(/[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}/)
  await expect(code.getByRole('heading')).toBeFocused()
  await passesAxe(page, 'code')
  await code.getByRole('button', { name: 'The team has it' }).click()
  await expect(code).toBeHidden()
  await expect(page.getByRole('button', { name: 'Add a team' })).toBeFocused()
  await page.reload()
  await expect(page.getByRole('list', { name: 'Teams' })).toContainText('2 people')
  await expect(page.getByText(/[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}/)).toHaveCount(0)
})

test('@db search a team, block it and bring it back', async ({ page }) => {
  const { id } = makeArena('games')
  for (const name of ['Alpha Made Up', 'Beta Made Up', 'Gamma Made Up']) someTeam(id, name)
  await openSession(page.context(), await makePerson('maintainer'), true)
  await page.goto(`/dashboard/dristi/${id}`)
  const teams = page.getByRole('list', { name: 'Teams' }).getByRole('listitem')
  await expect(teams).toHaveCount(3)
  await field(page, 'Search a team').fill('zzz')
  await expect(page.getByRole('heading', { name: 'No team with this name' })).toBeVisible()
  await field(page, 'Search a team').fill('bEta')
  await expect(teams).toHaveCount(1)
  await expect(page.getByRole('status').filter({ hasText: '1 team found' })).toHaveCount(1)
  await page.getByRole('link', { name: 'Beta Made Up' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Beta Made Up' })).toBeVisible()
  await page.getByRole('button', { name: 'Block', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('its name and its points')
  await page.getByRole('button', { name: 'Block the team' }).click()
  await expect(toast(page, 'The team is blocked')).toBeVisible()
  await expect(page.getByText('This team is blocked')).toBeVisible()
  await page.getByRole('button', { name: 'Unblock' }).click()
  await expect(page.getByText('This team is blocked')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Block', exact: true })).toBeFocused()

  await page.getByRole('button', { name: 'New code' }).click()
  await page.getByRole('button', { name: 'Make a new code' }).click()
  await expect(page.getByRole('region', { name: 'New code of Beta Made Up' })).toBeVisible()
})

test('@db the team pages work for everyone', async ({ page }) => {
  const { id } = makeArena('hackathon')
  const team = someTeam(id, 'Averyveryveryverylongteamnamewithoutgap')
  await openSession(page.context(), await makePerson('maintainer'), true)
  await everyoneCanUse(page, [
    `/dashboard/dristi/${id}`,
    `/dashboard/dristi/${id}/teams/${team.id}`,
  ])
})
