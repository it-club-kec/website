import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { makeTeamEvent, removeTeams } from '../support/dristi'
import { address, removeMine } from '../support/registrations'
import { everyoneCanUse, field, passesAxe, toast } from '../support/scores-pages'
import { openSession } from '../support/sessions'
import { sql, tag } from '../support/sql'

test.afterAll(() => {
  removeTeams()
  removeMine()
  removePeople()
})

test('@db staff open a hackathon for teams, a team registers, and its commits lead the board', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000)
  const title = `Night of ${tag()}`
  const { id, slug } = makeTeamEvent('hackathon', { set: { title: `'${title}'` } })
  await openSession(page.context(), await makePerson('maintainer'), true)
  await page.goto('/dashboard/dristi')
  await page.getByRole('button', { name: 'Add a hackathon' }).click()
  await passesAxe(page, 'dialog')
  await field(page, 'Event').selectOption(String(id))
  await field(page, 'People in a team, at most').fill('3')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(toast(page, 'Saved')).toBeVisible()
  await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible()

  const team = await (await browser.newContext()).newPage()
  await expect(async () => {
    await team.goto(`/events/${slug}`)
    await team.getByRole('link', { name: 'Register a team' }).click({ timeout: 1000 })
  }).toPass({ timeout: 30_000 })
  await expect(team).toHaveURL(`/events/${slug}/register`)
  const name = `Team ${tag()}`
  await field(team, 'Team name').fill(name)
  await field(team, 'Team leader’s name').fill('Test Leader')
  await field(team, 'Team leader’s college email').fill(address())
  await field(team, 'Who else is in the team?').fill('Second Person')
  await team.getByRole('checkbox', { name: /We have read/ }).check()
  await team.getByRole('button', { name: 'Register' }).click()
  await expect(team.getByRole('heading', { name: 'Your team is in' })).toBeFocused()
  const code = (await team.getByText(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/).textContent())!

  await team.goto(`/events/${slug}/repository`)
  await expect(team.getByRole('heading', { name: 'Not yet' })).toBeVisible()

  // It starts, and GitHub told us two commits.
  sql(`update public.events set starts_at = now() - interval '1 hour' where id = ${id};
    with r as (insert into public.repositories (team_id, full_name)
      select id, 'made-up-${tag()}/project' from public.teams where event_id = ${id} returning id)
    insert into public.commits (repository_id, sha, message) select r.id, md5(n::text) || '01234567',
      'Step ' || n from r, generate_series(1, 2) n`)
  await page.goto(`/dashboard/dristi/${id}`)
  await expect(page.getByRole('list', { name: 'Teams' })).toContainText('2 commits')
  await expect(page.getByRole('button', { name: /points/ })).toHaveCount(0)
  await passesAxe(page, 'teams')
  await page.getByRole('link', { name: 'Repositories' }).click()
  await expect(page.getByRole('heading', { name: 'Hackathon repositories' })).toBeVisible()
  await passesAxe(page, 'repositories')

  await expect(async () => {
    await team.goto(`/events/${slug}/repository`)
    await expect(field(team, 'Team code')).toBeVisible({ timeout: 1000 })
  }).toPass({ timeout: 90_000, intervals: [5_000] })
  await field(team, 'Team code').fill('AAAA-AAAA-AAAA')
  await field(team, 'Link of your repository').fill('github.com/a/b')
  await team.getByRole('button', { name: 'Add the repository' }).click()
  await expect(team.getByText('We do not know this code.', { exact: false }).first()).toBeVisible()

  await team.goto(`/events/${slug}/board`)
  const row = team.getByRole('list', { name: 'Teams by commits' }).getByRole('listitem')
  await expect(row).toContainText(name)
  await expect(row).toContainText('2 commits')
  await expect(team.getByText('Step 2')).toBeVisible()
  await expect(team.getByRole('region', { name: 'Your team' })).toContainText(name)
  const other = await (await browser.newContext()).newPage()
  await other.goto(`/events/${slug}/board`)
  await other.getByRole('button', { name: 'Enter team code' }).click()
  await field(other, 'Team code').fill(code)
  await other.getByRole('button', { name: 'Show my team' }).click()
  await expect(other.getByRole('region', { name: 'Your team' })).toContainText(name)

  await everyoneCanUse(team, [
    `/events/${slug}/board`,
    `/events/${slug}/register`,
    `/events/${slug}/repository`,
  ])
})

test('a hackathon that is not there has no pages, and nobody asks the database for its board', async ({
  request,
}) => {
  for (const page of ['board', 'register', 'repository'])
    expect((await request.get(`/events/first-website/${page}`)).status()).toBe(404)
  expect((await request.get('/api/live/own-first-website')).status()).toBe(404)
})

test('Leaderboards leads to the contest that is on, or says that none is', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('contentinfo').getByRole('link', { name: 'Leaderboards' }).click()
  // The hours of the made-up data decide: one contest is on, or it is a list.
  await expect(page).toHaveURL(/\/(dristi\/\w+|events\/[\w-]+\/board|leaderboards)$/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  if (page.url().endsWith('/leaderboards'))
    await expect(page.getByText(/on right now/)).toBeVisible()
  else await expect(page.getByRole('heading', { name: 'Leaderboard' })).toBeVisible()
})
