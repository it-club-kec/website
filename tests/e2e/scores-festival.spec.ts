import type { Page } from '@playwright/test'
import { makePerson, removePeople } from '../support/accounts'
import { makeFestival } from '../support/arenas'
import { expect, test } from '../support/browser'
import { makeChallenge, makeTeamEvent, removeTeams } from '../support/dristi'
import { mine, removeMine } from '../support/registrations'
import { everyoneCanUse, field, toast } from '../support/scores-pages'
import { openSession } from '../support/sessions'

test.afterAll(() => {
  removeTeams()
  removeMine()
  removePeople()
})

const part = (page: Page, words: string) =>
  page.getByRole('region', { name: 'Events, teams and scores' }).getByRole('listitem').filter({
    hasText: words,
  })

test('@db an organizer chooses the events of a festival and sees what is missing', async ({
  page,
  browser,
}) => {
  const festival = makeFestival()
  const { id: ctf } = makeTeamEvent('ctf', { set: { title: `'Flags ${mine}'` } })
  makeChallenge(ctf)
  await openSession(page.context(), await makePerson('maintainer'), true)
  await page.goto(`/dashboard/dristi?festival=${festival}`)
  const missing = page.getByRole('region', { name: 'Still to do' })
  await expect(missing).toContainText('The festival is a draft')
  await expect(missing.getByText('No event chosen.')).toHaveCount(3)

  const other = await (await browser.newContext()).newPage()
  await openSession(other.context(), await makePerson('maintainer'), true)
  await other.goto(`/dashboard/dristi?festival=${festival}`)

  await page.getByRole('button', { name: 'Choose the event for CTF' }).click()
  await field(page, 'Event').selectOption({ value: String(ctf) })
  await field(page, 'People in a team, at most').fill('11')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(field(page, 'People in a team, at most')).toBeFocused()
  await field(page, 'People in a team, at most').fill('3')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(toast(page, 'Saved')).toBeVisible()
  await expect(part(page, `Flags ${mine}`)).toContainText('0 teams of up to 3 people')
  await expect(missing).toContainText('1 challenge has no flag: Made up puzzle')
  await expect(page.getByRole('button', { name: 'Change the event for CTF' })).toBeFocused()

  // The other organizer still sees "No event chosen" and cannot overwrite the plan by accident.
  await other.getByRole('button', { name: 'Choose the event for CTF' }).click()
  await field(other, 'Event').selectOption({ value: String(ctf) })
  await other.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(other.getByText('Someone else changed this')).toBeVisible()
  await other.context().close()

  await page.getByRole('button', { name: 'Change the event for CTF' }).click()
  await field(page, 'Event').selectOption({ label: 'No CTF this time' })
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('button', { name: 'Choose the event for CTF' })).toBeVisible()
})

test('@db the festival page works for everyone', async ({ page }) => {
  await openSession(page.context(), await makePerson('maintainer'), true)
  await everyoneCanUse(page, [`/dashboard/dristi?festival=${makeFestival()}`])
})

test('@db a writer sees nothing of it', async ({ page }) => {
  await openSession(page.context(), await makePerson('writer'))
  await page.goto('/dashboard/dristi')
  await expect(page.getByRole('heading', { level: 1, name: 'Not part of your role' })).toBeVisible()
})
