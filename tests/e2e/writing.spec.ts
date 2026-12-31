import AxeBuilder from '@axe-core/playwright'
import type { Browser, Page } from '@playwright/test'
import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { removePosts } from '../support/posts'
import { openSession } from '../support/sessions'
import { sql, tag } from '../support/sql'

const run = tag()
test.afterAll(() => {
  removePosts(run)
  removePeople()
})

const noOverflow = async (page: Page) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0)

async function open(browser: Browser, role: 'writer' | 'admin', path: string) {
  const context = await browser.newContext()
  const person = await makePerson(role)
  await openSession(context, person, role === 'admin')
  const page = await context.newPage()
  await page.goto(path)
  return { page, person }
}
/** On a phone, "About this guide" is a sheet. */
async function about(page: Page, work: () => Promise<void>) {
  const opener = page.getByRole('button', { name: 'About', exact: true })
  const isSheet = await opener.isVisible()
  if (isSheet) await opener.click()
  await work()
  if (isSheet) await page.keyboard.press('Escape')
}
const press = (page: Page, name: string) =>
  page.getByRole('main').getByRole('button', { name, exact: true }).click()

test('@db a guide goes from the first word to the site, and its old link goes on working', async ({
  browser,
}) => {
  const { page: writer } = await open(browser, 'writer', '/dashboard/guides')
  await expect(writer.getByRole('heading', { name: 'No guides yet' })).toBeVisible()
  await writer.getByRole('link', { name: 'Write a guide' }).first().click()
  await writer.getByRole('textbox', { name: 'Title', exact: true }).fill(`Solder a cable ${run}`)
  await about(writer, () =>
    expect(writer.getByRole('textbox', { name: 'Link' })).toHaveValue(`solder-a-cable-${run}`),
  )
  await press(writer, 'Send to review')
  await expect(writer.getByText('Add a step or some text first.')).toBeVisible()
  await expect(writer.getByRole('textbox', { name: 'What you can do after reading' })).toBeFocused()

  await writer.keyboard.type('Fix a broken cable.')
  await writer.keyboard.press('Enter')
  await writer.keyboard.type('## Heat the iron')
  await press(writer, 'Send to review')
  await expect(writer.getByText('Sent to review')).toBeVisible()
  await expect(writer).toHaveURL(/guides\/\d+$/)
  await expect(writer.getByText('In review').filter({ visible: true })).toBeVisible()

  const id = new URL(writer.url()).pathname.split('/').at(-1)
  const { page: admin } = await open(browser, 'admin', '/dashboard/guides?show=review')
  await admin.getByRole('link', { name: `Edit Solder a cable ${run}` }).click()
  await expect(admin.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue(
    `Solder a cable ${run}`,
  )
  // Asked for without a browser, which loads pages ahead. Next keeps the old text of a page for a
  // minute when it was being built at the very moment of a save.
  const visitor = await (await browser.newContext()).newPage()
  const isListed = async () =>
    (await (await visitor.request.get('/guides')).text()).includes(`Solder a cable ${run}`)
  expect(await isListed()).toBe(false)
  await press(admin, 'Publish')
  await expect(admin.getByText('Published. It is on the site now.')).toBeVisible()
  await expect.poll(isListed, { timeout: 5_000 }).toBe(true)

  await about(admin, () => admin.getByRole('textbox', { name: 'Link' }).fill(`fix-a-cable-${run}`))
  await press(admin, 'Update the site')
  await expect(admin.getByText('Saved. It is on the site now.')).toBeVisible()
  await visitor.goto(`/guides/solder-a-cable-${run}`)
  await expect(visitor).toHaveURL(`/guides/fix-a-cable-${run}`)
  await expect(visitor.getByRole('heading', { name: 'Heat the iron' })).toBeVisible()

  await writer.goto(`/dashboard/guides/${id}`)
  await expect(
    writer.getByText('Ask a lead writer or an admin when something in it has to change.'),
  ).toBeVisible()
  await expect(writer.getByRole('textbox')).toHaveCount(0)

  await admin.getByRole('button', { name: 'More for this guide' }).click()
  await admin.getByRole('menuitem', { name: 'Take off the site' }).click()
  await expect(admin.getByText('It is a draft again and not on the site')).toBeVisible()
  await visitor.reload()
  await expect(visitor.getByRole('heading', { name: 'Heat the iron' })).toHaveCount(0)
  await Promise.all([writer, admin, visitor].map((page) => page.context().close()))
})

test('@db two people save at once, and nobody loses what they typed', async ({ browser }) => {
  const { page: writer } = await open(browser, 'writer', '/dashboard/blog/new')
  await writer.getByRole('textbox', { name: 'Title', exact: true }).fill(`Two hands ${run}`)
  await press(writer, 'Save')
  await expect(writer).toHaveURL(/blog\/\d+$/)
  const { page: admin } = await open(browser, 'admin', new URL(writer.url()).pathname)
  await admin.getByRole('textbox', { name: 'What it is about' }).fill('Words of the admin.')
  await about(admin, async () => {
    await admin.getByRole('combobox', { name: 'Theme' }).selectOption('news')
  })
  await press(admin, 'Save')
  await expect(admin.getByText('Saved', { exact: true })).toBeVisible()

  const summary = writer.getByRole('textbox', { name: 'What it is about' })
  await summary.fill('Words of the writer.')
  await press(writer, 'Save')
  const warning = writer.getByText('Somebody else saved this while you were writing')
  await expect(warning).toBeVisible()
  await expect(writer.getByText('You both changed: summary.')).toBeVisible()
  await expect(summary).toHaveValue('Words of the writer.')
  await about(writer, () =>
    expect(writer.getByRole('combobox', { name: 'Theme' })).toHaveValue('news'),
  )
  await writer.getByRole('link', { name: 'Media' }).click()
  await writer.getByRole('button', { name: 'Stay here' }).click()
  await press(writer, 'Save')
  await expect(warning).toHaveCount(0)
  await expect
    .poll(() => sql(`select summary from public.posts where slug = 'two-hands-${run}'`))
    .toBe('Words of the writer.')
  await Promise.all([writer, admin].map((page) => page.context().close()))
})

test('@db leaving with unsaved words asks first', async ({ browser }) => {
  const { page, person } = await open(browser, 'writer', '/dashboard/blog')
  await page.getByRole('link', { name: 'New article' }).first().click()
  await expect(page.getByRole('heading', { name: 'New article' })).toBeVisible()
  const media = page.getByRole('link', { name: 'Media' })
  const dialog = page.getByRole('dialog', { name: 'Leave without saving?' })
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill(`Do not lose me ${run}`)
  await media.click()
  await dialog.getByRole('button', { name: 'Stay here' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue(
    `Do not lose me ${run}`,
  )
  await page.evaluate(() => history.back())
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(/blog\/new$/)
  await media.click()
  await dialog.getByRole('button', { name: 'Leave' }).click()
  await expect(page).toHaveURL(/dashboard\/media$/)

  await page.goto('/dashboard/blog/new')
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill(`Saved words ${run}`)
  await press(page, 'Save')
  await expect(page).toHaveURL(/blog\/\d+$/)
  await media.click()
  await expect(page).toHaveURL(/dashboard\/media$/)
  expect(sql(`select count(*) from public.posts where author = '${person.id}'`)).toBe('1')
  await page.context().close()
})

test('@db a page that was left starts again with the newest words', async ({ browser }) => {
  const { page, person } = await open(browser, 'writer', '/dashboard')
  sql(`insert into public.posts (kind, slug, title, summary, author)
    values ('guide', 'again-${run}', 'Open me again', 'First words.', '${person.id}')`)
  await page.getByRole('link', { name: 'Guides' }).click()
  const summary = page.getByRole('textbox', { name: 'What you can do after reading' })
  await page.getByRole('link', { name: 'Edit Open me again' }).click()
  await expect(summary).toHaveValue('First words.')
  await page.getByRole('link', { name: 'Guides' }).click()
  sql(`update public.posts set summary = 'Newer words.' where slug = 'again-${run}'`)
  await page.getByRole('link', { name: 'Edit Open me again' }).click()
  await expect(summary).toHaveValue('Newer words.')

  await page.getByRole('link', { name: 'Guides' }).click()
  const title = page.getByRole('textbox', { name: 'Title', exact: true })
  for (const name of ['One', 'Two']) {
    await page.getByRole('link', { name: 'Write a guide' }).click()
    await expect(title).toHaveValue('')
    await title.fill(`${name} after the other ${run}`)
    await press(page, 'Save')
    await expect(page).toHaveURL(/guides\/\d+$/)
    await page.getByRole('link', { name: 'Guides' }).click()
    await expect(
      page.getByRole('link', { name: `Edit ${name} after the other ${run}` }),
    ).toBeVisible()
  }
  await page.context().close()
})

test('@db the trash gives a guide back as a draft', async ({ browser }) => {
  const { page, person } = await open(browser, 'writer', '/dashboard')
  sql(`insert into public.posts (kind, slug, title, author, state)
    values ('guide', 'thrown-${run}', 'Thrown away', '${person.id}', 'in_review')`)
  await page.goto('/dashboard/guides')
  const menu = page.getByRole('button', { name: 'More for Thrown away' })
  await menu.focus()
  await page.keyboard.press('Enter')
  await page.getByRole('menuitem', { name: 'Move to trash' }).press('Enter')
  await expect(page.getByText('Moved to trash for 30 days')).toBeVisible()
  await expect(menu).toHaveCount(0)
  await page.getByRole('link', { name: 'Trash' }).click()
  await expect(page).toHaveURL(/show=trash/)
  await menu.click()
  await page.getByRole('menuitem', { name: 'Bring back as a draft' }).click()
  await expect(page.getByRole('heading', { name: 'The trash is empty' })).toBeVisible()
  expect(sql(`select state from public.posts where slug = 'thrown-${run}'`)).toBe('draft')
  await page.context().close()
})

test('@db list and editor are clean in both themes, on a small screen and with large text', async ({
  browser,
}) => {
  const { page, person } = await open(browser, 'writer', '/dashboard')
  const id = sql(`insert into public.posts (kind, slug, title, summary, author, blocks)
    values ('guide', 'clean-${run}', 'Averylongwordwithoutanyspaceinsideitatallreally', 'Short.',
      '${person.id}', '[{"type":"heading","text":"One"},{"type":"text","text":[{"text":"Two"}]},
      {"type":"code","title":"Terminal","code":"echo hello"}]') returning id`)
  for (const path of ['/dashboard/guides', `/dashboard/guides/${id}`]) {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    if (path.endsWith(id)) {
      await page.getByRole('textbox', { name: 'Steps' }).click()
    }
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    }
    await page.setViewportSize({ width: 320, height: 640 })
    await noOverflow(page)
    await page.setViewportSize({ width: 640, height: 640 })
    await page.addStyleTag({ content: 'html { font-size: 200% }' })
    await noOverflow(page)
  }
  await page.getByRole('button', { name: 'Preview' }).click()
  await expect(page.getByRole('heading', { name: 'One' })).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await noOverflow(page)
  await page.context().close()
})
