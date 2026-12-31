import { randomBytes } from 'node:crypto'
import { makePerson, removePeople } from '../support/accounts'
import { makeArena } from '../support/arenas'
import { expect, test } from '../support/browser'
import { makeChallenge, makeTeam, removeTeams } from '../support/dristi'
import { removeMine } from '../support/registrations'
import { everyoneCanUse, field, passesAxe, toast } from '../support/scores-pages'
import { openSession } from '../support/sessions'
import { sql, tag } from '../support/sql'

test.afterAll(() => {
  removeTeams()
  removeMine()
  removePeople()
})

test('@db a challenge from the first word to the board, with a flag and a hint', async ({
  page,
}) => {
  test.slow()
  const { id } = makeArena('ctf')
  const flag = `made{${tag()}}`
  const answers: string[] = []
  page.on('response', async (response) => {
    if (response.request().method() === 'POST') {
      answers.push(await response.text().catch(() => ''))
    }
  })
  await openSession(page.context(), await makePerson('maintainer'), true)
  await page.goto(`/dashboard/dristi/${id}/challenges`)
  await page.getByRole('link', { name: 'New challenge' }).first().click()
  await field(page, 'Title').fill('Hidden words')
  await expect(field(page, 'Link')).toHaveValue('/dristi/ctf/hidden-words')
  await field(page, 'Category').fill('Web')
  await field(page, 'Points').fill('0')
  await page.getByRole('button', { name: 'Save the draft' }).first().click()
  await expect(field(page, 'Points')).toBeFocused()
  await field(page, 'Points').fill('250')
  const look = page.getByRole('region', { name: 'What players see' })
  await expect(look).toContainText('Web, 250 points')
  await page.getByRole('button', { name: 'Save the draft' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Hidden words' })).toBeVisible()

  await field(page, 'Correct answer').fill(flag)
  await page.getByRole('button', { name: 'Set the flag' }).click()
  await expect(toast(page, 'The flag is set')).toBeVisible()
  await expect(page.getByText('Nobody can read the flag back')).toBeVisible()
  await expect(field(page, 'New flag')).toHaveValue('')

  await page.getByRole('button', { name: 'Add a hint' }).click()
  await field(page, 'Hint').fill('Look at the source')
  await passesAxe(page, 'hint')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Shown since')).toBeVisible()
  await expect(look).toContainText('Hint 1')
  await page.getByRole('button', { name: 'Delete hint 1' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('No hints yet.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add a hint' })).toBeFocused()

  await page.getByRole('button', { name: 'Publish' }).click()
  await expect(page.getByText('Published', { exact: true }).first()).toBeVisible()
  await page.reload()
  expect(await page.content()).not.toContain(flag)
  expect(answers.join()).not.toContain(flag)

  await page.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('button', { name: 'Bring back Hidden words' }).click()
  await expect(page.getByRole('link', { name: /Hidden words/ })).toContainText('Draft')
})

test('@db the CTF pages work for everyone', async ({ page }) => {
  const { id } = makeArena('ctf')
  const challenge = makeChallenge(id)
  const team = makeTeam(id, randomBytes(32).toString('base64url'))
  sql(`insert into public.solves (team_id, challenge_id) values (${team.id}, ${challenge.id})`)
  sql(`insert into public.challenge_hints (challenge_id, body, shown_at)
    values (${challenge.id}, 'A made up hint', now() + interval '1 hour')`)
  await openSession(page.context(), await makePerson('maintainer'), true)
  const home = `/dashboard/dristi/${id}/challenges`
  await page.goto(`${home}/${challenge.id}`)
  await expect(page.getByRole('region', { name: 'Solved by' })).toContainText(team.name)
  await everyoneCanUse(page, [home, `${home}/new`, `${home}/${challenge.id}`])
})
