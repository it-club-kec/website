import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { openSession } from '../support/sessions'
import { sql, tag } from '../support/sql'

const run = tag()
test.afterAll(() => {
  sql(`delete from public.pages where slug like '%-${run}'`)
  removePeople()
})

test('@db find a deleted page in Activity and bring it back', async ({ browser }) => {
  const context = await browser.newContext()
  const admin = await makePerson('admin')
  await openSession(context, admin, true)
  sql(`begin; set local app.actor = '${admin.id}';
    insert into public.pages (slug, title) values ('lost-${run}', 'Lost ${run}');
    update public.pages set deleted_at = now() where slug = 'lost-${run}'; commit`)
  const page = await context.newPage()
  await page.goto('/dashboard/activity')
  const search = page.getByRole('searchbox', { name: 'Search a person or page' })
  await search.fill(`Lost ${run}`)
  await search.press('Enter')
  await expect(page).toHaveURL(/q=Lost/)
  const lines = page
    .getByRole('main')
    .getByRole('listitem')
    .filter({ hasText: `Lost ${run}` })
  await expect(lines).toHaveCount(2)

  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download' }).click(),
  ])
  expect(file.suggestedFilename()).toMatch(/^activity-\d{4}-\d\d-\d\d\.csv$/)

  const back = page.getByRole('button', { name: `Bring back Lost ${run}` })
  await back.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('It is back as a draft')).toBeVisible()
  await expect(back).toHaveCount(0)
  await expect(lines.first()).toContainText('brought back a page')
  await expect(page.locator('body')).not.toBeFocused()

  await page.getByRole('link', { name: 'Accounts' }).click()
  await expect(page.getByRole('heading', { name: 'Nothing found' })).toBeVisible()
  await expect(page).toHaveURL(/show=accounts/)
})
