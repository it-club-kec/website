import type { Browser, BrowserContext, Page } from '@playwright/test'
import { makePerson, removePeople } from '../support/accounts'
import { makeArena } from '../support/arenas'
import { expect, test } from '../support/browser'
import { makeChallenge, removeTeams } from '../support/dristi'
import { removePosts } from '../support/posts'
import { makeEvent, removeMine } from '../support/registrations'
import { openSession } from '../support/sessions'
import { sql, tag } from '../support/sql'

/** Typed words are never lost, whatever the person does next. */

const run = tag()
test.afterAll(() => {
  removePosts(run)
  sql(`delete from public.pages where slug like '%-${run}'`)
  removeTeams()
  removeMine()
  removePeople()
})

let count = 0
const line = (words: string, id = 1) =>
  JSON.stringify([{ id, type: 'text', text: [{ text: words }] }])
function makeGuide(author: string, { isLive = false, words = 'First words.' } = {}) {
  const slug = `keeps-${++count}-${test.info().project.name}-${run}`
  return sql(`insert into public.posts (kind, slug, title, summary, author, state, published_at, blocks)
    values ('guide', '${slug}', 'Made up', 'Short.', '${author}',
      ${isLive ? `'published', now()` : `'draft', null`}, '${line(words)}') returning id`)
}
const wordsOf = (id: string, table = 'posts') =>
  sql(`select blocks from public.${table} where id = ${id}`)

async function logIn(browser: Browser, role: 'writer' | 'admin' = 'writer') {
  const context = await browser.newContext()
  const person = await makePerson(role)
  await openSession(context, person, role === 'admin')
  return { context, person }
}
const textOf = (page: Page, name = 'Steps') =>
  page.getByRole('textbox', { name, exact: true }).filter({ visible: true })
async function open(context: BrowserContext, address: string, name?: string) {
  const page = await context.newPage()
  await page.goto(address)
  await expect(textOf(page, name)).toBeVisible()
  return page
}
const titleOf = (page: Page) =>
  page.getByRole('textbox', { name: 'Title', exact: true }).filter({ visible: true })
const status = (page: Page, words: string | RegExp) =>
  page
    .getByRole('main')
    .locator('p:not(.sr-only, [aria-hidden])')
    .filter({ hasText: words, visible: true })
const button = (page: Page, name: string) =>
  page.getByRole('main').getByRole('button', { name, exact: true }).filter({ visible: true })
const soon = { timeout: 12_000 }

/** At the end of the text. */
async function add(page: Page, words: string, name?: string) {
  await toEnd(page, name)
  await page.keyboard.type(words)
}
/** The key for it is another one on every system. */
async function toEnd(page: Page, name?: string) {
  const last = textOf(page, name).locator('p').last()
  await last.click()
  await last.evaluate((element) => {
    getSelection()!.selectAllChildren(element)
    getSelection()!.collapseToEnd()
  })
}
/** On a phone the links of the menu are out of sight. */
const goTo = (page: Page, address: string) =>
  page.evaluate(
    (href) => document.querySelector<HTMLElement>(`a[href="${href}"]`)!.click(),
    address,
  )
const crash = (page: Page) => page.close({ runBeforeUnload: false })
const question = (page: Page) => page.getByRole('dialog', { name: 'Leave without saving?' })

test('@db the way back shows the last words, and a letter saves them all', async ({ browser }) => {
  const { context, person } = await logIn(browser)
  const id = makeGuide(person.id)
  const page = await open(context, `/dashboard/guides/${id}`)
  await add(page, ' A new paragraph.')
  await expect(status(page, /^Saved$/)).toBeVisible(soon)
  await goTo(page, '/dashboard/guides')
  await expect(page.getByRole('heading', { level: 1, name: 'Guides' })).toBeVisible()
  await page.goBack()
  await expect(textOf(page)).toContainText('A new paragraph.')
  await add(page, 'x')
  await expect.poll(() => wordsOf(id), soon).toContain('A new paragraph.x')
  await context.close()
})

test('@db the way back to a new guide and to a live one keeps the words too', async ({
  browser,
}) => {
  const { context, person } = await logIn(browser, 'admin')
  const page = await open(context, '/dashboard/guides/new')
  await titleOf(page).fill(`Back ${test.info().project.name} ${run}`)
  await add(page, 'All my words.')
  await expect(page).toHaveURL(/guides\/\d+$/, soon)
  await expect(status(page, /^Saved$/)).toBeVisible(soon)
  const id = page.url().split('/').at(-1)!
  await goTo(page, '/dashboard/guides')
  await expect(page.getByRole('heading', { level: 1, name: 'Guides' })).toBeVisible()
  await page.goBack()
  await expect(textOf(page)).toContainText('All my words.')
  await add(page, 'x')
  await expect.poll(() => wordsOf(id), soon).toContain('All my words.x')

  const live = makeGuide(person.id, { isLive: true })
  await page.goto(`/dashboard/guides/${live}`)
  await add(page, ' On the site.')
  await button(page, 'Update the site').click()
  await expect.poll(() => wordsOf(live), soon).toContain('On the site.')
  await expect(page.getByText('Saved. It is on the site now.')).toBeVisible()
  await add(page, ' Not sent.')
  await goTo(page, '/dashboard/guides')
  await question(page).getByRole('button', { name: 'Leave' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Guides' })).toBeVisible()
  await page.goBack()
  await expect(textOf(page)).toContainText('On the site. Not sent.')
  // It still knows that these words are not saved.
  await goTo(page, '/dashboard/guides')
  await expect(question(page)).toBeVisible()
  await question(page).getByRole('button', { name: 'Stay here' }).click()
  await add(page, 'x')
  await button(page, 'Update the site').click()
  await expect.poll(() => wordsOf(live), soon).toContain('On the site. Not sent.x')
  await context.close()
})

test('@db the way back keeps the words of an event, a page and a challenge', async ({
  browser,
}) => {
  test.slow()
  const { context } = await logIn(browser, 'admin')
  const event = String(makeEvent().id)
  const slug = `keeps-${test.info().project.name}-${run}`
  const extra = sql(
    `insert into public.pages (slug, title, blocks) values ('${slug}', 'Made up', '${line('First.')}') returning id`,
  )
  const arena = makeArena('ctf').id
  const challenge = String(makeChallenge(arena).id)
  const places = [
    { table: 'events', id: event, address: `/dashboard/events/${event}/details`, label: 'Text' },
    { table: 'pages', id: extra, address: `/dashboard/pages/${extra}`, label: 'Text' },
    {
      table: 'challenges',
      id: challenge,
      address: `/dashboard/dristi/${arena}/challenges/${challenge}`,
      label: 'What players read',
    },
  ]
  for (const { table, id, address, label } of places) {
    const page = await open(context, address, label)
    const save = () =>
      page
        .getByRole('main')
        .getByRole('button', { name: /^(Save|Update the site)/ })
        .filter({ visible: true })
        .first()
        .click()
    await add(page, ' Second words.', label)
    await save()
    await expect.poll(() => wordsOf(id, table), soon).toContain('Second words.')
    await goTo(page, '/dashboard/guides')
    await expect(page.getByRole('heading', { level: 1, name: 'Guides' })).toBeVisible()
    await page.goBack()
    await expect(textOf(page, label)).toContainText('Second words.')
    await add(page, 'x', label)
    await save()
    await expect.poll(() => wordsOf(id, table), soon).toContain('Second words.x')
    await crash(page)
  }
  await context.close()
})

test('@db typing without a pause is kept: by a crash, by a link and by the server', async ({
  browser,
}) => {
  test.slow()
  const { context, person } = await logIn(browser, 'admin')
  const live = makeGuide(person.id, { isLive: true })
  let page = await open(context, `/dashboard/guides/${live}`)
  await toEnd(page)
  await page.keyboard.type('0123456789'.repeat(10), { delay: 60 })
  // At once, so no pause has saved anything.
  await goTo(page, '/dashboard/guides')
  await expect(question(page)).toBeVisible({ timeout: 2_000 })
  await question(page).getByRole('button', { name: 'Stay here' }).click()
  await page.keyboard.type('abcdefghij'.repeat(5), { delay: 60 })
  await crash(page)
  page = await open(context, `/dashboard/guides/${live}`)
  await button(page, 'Bring them back').click()
  await expect(textOf(page)).toContainText('0123456789'.repeat(10) + 'abcdefghij'.repeat(3))
  await crash(page)

  const draft = makeGuide(person.id)
  page = await open(context, `/dashboard/guides/${draft}`)
  await toEnd(page)
  let isTyping = true
  const typing = (async () => {
    while (isTyping) await page.keyboard.type('word ', { delay: 100 })
  })()
  await expect.poll(() => wordsOf(draft), { timeout: 20_000 }).toContain('word word')
  isTyping = false
  await typing
  await context.close()
})

test('@db new words and offered words are both kept', async ({ browser }) => {
  test.slow()
  const { context, person } = await logIn(browser, 'admin')
  const live = makeGuide(person.id, { isLive: true })
  let page = await open(context, `/dashboard/guides/${live}`)
  await add(page, ' Old words.')
  await expect(status(page, 'on this device only')).toBeVisible()
  await crash(page)

  // New ones while the old ones are offered, and one more crash.
  page = await open(context, `/dashboard/guides/${live}`)
  await expect(button(page, 'Bring them back')).toBeVisible()
  await add(page, ' New words.')
  await expect(status(page, 'on this device only')).toBeVisible()
  await crash(page)
  page = await open(context, `/dashboard/guides/${live}`)
  await button(page, 'Bring them back').click()
  await expect(textOf(page)).toContainText('New words.')
  // Both changed the same part, so one is here and the other one is offered.
  await button(page, 'Bring them back').click()
  await expect(textOf(page)).toContainText('Old words.')
  await button(page, 'Bring them back').click()
  await expect(textOf(page)).toContainText('New words.')
  await crash(page)

  // A draft: what was typed here goes to the server, and bringing old words loses nothing.
  const draft = makeGuide(person.id)
  page = await open(context, `/dashboard/guides/${draft}`)
  await context.setOffline(true)
  await add(page, ' Old words.')
  await expect(status(page, 'No connection.')).toBeVisible(soon)
  await crash(page)
  await context.setOffline(false)
  page = await open(context, `/dashboard/guides/${draft}`)
  await expect(button(page, 'Bring them back')).toBeVisible()
  await add(page, ' New words.')
  await expect.poll(() => wordsOf(draft), soon).toContain('New words.')
  await button(page, 'Bring them back').click()
  await expect(textOf(page)).toContainText('Old words.')
  await button(page, 'Bring them back').click()
  await expect(textOf(page)).toContainText('New words.')
  await context.close()
})

test('@db words of one new guide wait until somebody decides about them', async ({ browser }) => {
  const { context } = await logIn(browser)
  let page = await open(context, '/dashboard/guides/new')
  await add(page, 'The first new guide.')
  await expect(status(page, 'on this device only')).toBeVisible(soon)
  await crash(page)
  page = await open(context, '/dashboard/guides/new')
  await expect(button(page, 'Bring them back')).toBeVisible()
  await titleOf(page).fill(`Another ${test.info().project.name} ${run}`)
  await expect(page).toHaveURL(/guides\/\d+$/, soon)
  await crash(page)
  page = await open(context, '/dashboard/guides/new')
  await button(page, 'Bring them back').click()
  await expect(textOf(page)).toContainText('The first new guide.')
  await context.close()
})

test('@db Markdown that is too long is not saved, and says so', async ({ browser }) => {
  const { context, person } = await logIn(browser)
  const id = makeGuide(person.id)
  let page = await open(context, `/dashboard/guides/${id}`)
  const box = () => page.getByRole('textbox', { name: 'Steps as Markdown' })
  const long = Array.from({ length: 301 }, (_, index) => `Part ${index + 1}`).join('\n\n')
  await expect(async () => {
    await page.getByText('Markdown', { exact: true }).click()
    await expect(box()).toBeVisible({ timeout: 500 })
  }).toPass()
  await box().fill(long)
  await expect(status(page, 'more than 300 parts')).toBeVisible(soon)
  await expect(status(page, /^Saved$/)).toHaveCount(0)
  await goTo(page, '/dashboard/guides')
  await expect(question(page)).toBeVisible()
  await question(page).getByRole('button', { name: 'Stay here' }).click()
  expect(wordsOf(id)).toContain('First words.')
  await crash(page)
  page = await open(context, `/dashboard/guides/${id}`)
  await button(page, 'Bring them back').click()
  await expect(box()).toHaveValue(long)
  // Made short enough, it is an article again.
  await box().fill('Part 1\n\nPart 2')
  await expect.poll(() => wordsOf(id), soon).toContain('Part 2')
  await context.close()
})

test('@db a Markdown file without lines at the top leaves the title alone', async ({ browser }) => {
  const { context, person } = await logIn(browser)
  const id = makeGuide(person.id, { words: '' })
  sql(`update public.posts set blocks = '[]' where id = ${id}`)
  const page = await open(context, `/dashboard/guides/${id}`)
  await titleOf(page).fill('My own title')
  const input = page.locator('input[type=file][accept*=".md"]')
  await expect(async () => {
    await input.setInputFiles({
      name: 'words.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from('Only some words.'),
    })
    await expect(textOf(page)).toContainText('Only some words.', { timeout: 500 })
  }).toPass()
  await expect(titleOf(page)).toHaveValue('My own title')
  const about = page.getByRole('textbox', { name: 'What you can do after reading' })
  await expect(about).toHaveValue('Short.')
  await page.getByText('Markdown', { exact: true }).click()
  await page.getByRole('textbox', { name: 'Steps as Markdown' }).fill('Without any lines.')
  await expect.poll(() => wordsOf(id), soon).toContain('Without any lines.')
  await expect(titleOf(page)).toHaveCount(0)
  await page.getByText('Write', { exact: true }).click()
  await expect(titleOf(page)).toHaveValue('My own title')
  await expect(about).toHaveValue('Short.')
  await context.close()
})

test('@db two tabs keep their own words, and logging out takes them all away', async ({
  browser,
}) => {
  test.slow()
  const { context, person } = await logIn(browser, 'admin')
  const live = makeGuide(person.id, { isLive: true })
  const [one, two] = [
    await open(context, `/dashboard/guides/${live}`),
    await open(context, `/dashboard/guides/${live}`),
  ]
  const copies = (page: Page) =>
    page.evaluate(() => Object.keys(localStorage).filter((name) => name.includes('words')).length)
  await add(one, ' From one.')
  await expect(status(one, 'on this device only')).toBeVisible()
  await add(two, ' From two.')
  await expect(status(two, 'on this device only')).toBeVisible()
  expect(await copies(two)).toBe(2)
  // Nobody is offered the words of a page that is still open.
  const three = await open(context, `/dashboard/guides/${live}`)
  await expect(button(three, 'Update the site')).toBeVisible()
  await three.waitForTimeout(500)
  await expect(button(three, 'Bring them back')).toHaveCount(0)
  await button(two, 'Update the site').click()
  await expect(two.getByText('Saved. It is on the site now.')).toBeVisible()
  expect(await copies(two)).toBe(1)
  await crash(one)
  await three.reload()
  await button(three, 'Bring them back').click()
  await expect(textOf(three)).toContainText('From one.')
  await crash(three)

  // An old copy of anybody goes with the next visit.
  await two.evaluate(() =>
    localStorage.setItem('itclub:words:somebody:guide:1:x', JSON.stringify({ at: 1 })),
  )
  await two.goto('/dashboard/settings')
  await expect.poll(() => copies(two)).toBe(1)
  await two.getByRole('main').getByRole('button', { name: 'Log out', exact: true }).click()
  const dialog = two.getByRole('dialog', { name: 'Log out and delete your words?' })
  await dialog.getByRole('button', { name: 'Stay logged in' }).click()
  await two.getByRole('main').getByRole('button', { name: 'Log out', exact: true }).click()
  await dialog.getByRole('button', { name: 'Log out and delete' }).click()
  await expect(two).toHaveURL(/\/login/)
  expect(await copies(two)).toBe(0)
  await context.close()
})

test('@db another person on the same page never gets the words of the first one', async ({
  browser,
}) => {
  const { context } = await logIn(browser)
  const page = await open(context, '/dashboard/guides/new')
  const second = await makePerson('writer')
  await context.clearCookies()
  await openSession(context, second, false)
  await add(page, 'Words of the first one.')
  await titleOf(page).fill(`Whose ${test.info().project.name} ${run}`)
  await expect(status(page, 'Another person is logged in here now.')).toBeVisible(soon)
  await button(page, 'Save').click()
  await expect(
    page.getByRole('alert').filter({ hasText: 'Another person is logged in here now.' }),
  ).toBeVisible()
  expect(sql(`select count(*) from public.posts where author = '${second.id}'`)).toBe('0')
  await context.close()
})

test('@db a server that never answers is named, and the words are kept', async ({ browser }) => {
  test.setTimeout(90_000)
  const { context, person } = await logIn(browser)
  const id = makeGuide(person.id)
  let page = await open(context, `/dashboard/guides/${id}`)
  await page.route('**/*', (route) =>
    route.request().method() === 'POST' ? undefined : route.fallback(),
  )
  await add(page, ' Still here.')
  await expect(status(page, 'The site does not answer.')).toBeVisible({ timeout: 45_000 })
  expect(
    await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes('words'))),
  ).toHaveLength(1)
  await crash(page)
  page = await open(context, `/dashboard/guides/${id}`)
  // Safari sends what hangs as soon as the page is closed, so the words can be there already.
  const isThere = textOf(page).filter({ hasText: 'Still here.' })
  await expect(button(page, 'Bring them back').or(isThere)).toBeVisible()
  if (!(await isThere.isVisible())) await button(page, 'Bring them back').click()
  await expect.poll(() => wordsOf(id), soon).toContain('Still here.')
  await context.close()
})

test('@db small things: names, sizes, files and what is said aloud', async ({
  browser,
  isMobile,
}) => {
  const { context } = await logIn(browser)
  const page = await open(context, '/dashboard/guides/new')
  const said = page.getByRole('main').locator('p[role=status]').first()
  await add(page, 'Words.')
  await expect(said).toContainText('Write a title first.', soon)
  await titleOf(page).fill(`Small ${test.info().project.name} ${run}`)
  await expect(said).toHaveText('Saved', soon)
  await expect(page.getByRole('heading', { level: 1, name: 'Edit guide' })).toBeVisible()
  await expect(page).toHaveTitle(/^Edit guide/)

  const input = page.locator('input[type=file][accept*=".md"]')
  await input.setInputFiles({
    name: 'photo.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0xff, 0xfe, 0]),
  })
  await expect(page.getByText('This file holds no text that we can read.')).toBeVisible()
  await expect(textOf(page)).toHaveText('Words.')

  if (isMobile) {
    await page.setViewportSize({ width: 320, height: 640 })
    const bar = page.getByRole('toolbar').filter({ visible: true })
    expect((await bar.boundingBox())!.height).toBeLessThan(50)
    for (let count = 0; count < 25; count++) await page.keyboard.press('Enter')
    await page.keyboard.type('Far below.')
    await expect(status(page, /^Saved$/)).not.toBeInViewport()
    await expect(
      page.locator('p[aria-hidden]').filter({ hasText: /^Saved$/, visible: true }),
    ).toBeInViewport(soon)
  }
  await context.close()
})

test('@db every button of the editor works after every other one, without loading again', async ({
  browser,
}) => {
  test.slow()
  const { context, person } = await logIn(browser, 'admin')
  const id = makeGuide(person.id)
  const page = await open(context, `/dashboard/guides/${id}`)
  const state = () => sql(`select state from public.posts where id = ${id}`)
  const press = async (name: string, next: string) => {
    await button(page, name).click()
    await expect.poll(state, soon).toBe(next)
  }
  const menu = async (name: string) => {
    await page
      .getByRole('button', { name: 'More for this guide' })
      .filter({ visible: true })
      .click()
    await page.getByRole('menuitem', { name }).click()
  }
  const alone = () =>
    expect(page.getByText(/Somebody else|while you were writing|You both changed/)).toHaveCount(0)

  await add(page, ' One.')
  await press('Save', 'draft')
  await press('Publish', 'published')
  await add(page, ' Two.')
  await button(page, 'Update the site').click()
  await expect.poll(() => wordsOf(id), soon).toContain('One. Two.')
  await menu('Take off the site')
  await expect.poll(state, soon).toBe('draft')
  await press('Publish', 'published')
  await alone()
  await menu('Take off the site')
  await expect.poll(state, soon).toBe('draft')
  // Now it saves itself again.
  await add(page, ' Three.')
  await expect.poll(() => wordsOf(id), soon).toContain('Two. Three.')
  await alone()
  await press('Publish', 'published')
  await expect(button(page, 'Update the site')).toBeVisible()

  await menu('Move to trash')
  await expect(page).toHaveURL(/guides$/)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(state, soon).toBe('draft')
  await page.goBack()
  await expect(textOf(page)).toContainText('Three.')
  await add(page, ' Four.')
  await press('Publish', 'published')
  await expect.poll(() => wordsOf(id), soon).toContain('Three. Four.')
  await alone()

  // Somebody else saves, and then this person takes it off the site: their words are still found.
  sql(`update public.posts set blocks = '${line('Theirs.')}' where id = ${id}`)
  await menu('Take off the site')
  await expect.poll(state, soon).toBe('draft')
  await add(page, ' Mine.')
  await expect(status(page, 'Somebody else changed this.')).toBeVisible(soon)
  expect(wordsOf(id)).toContain('Theirs.')
  await context.close()
})

/** The menu below the name, as it is beside every editor. */
async function logOutFromMenu(page: Page) {
  await page.getByRole('button', { name: 'Account menu' }).filter({ visible: true }).click()
  await page.getByRole('menuitem', { name: 'Log out' }).filter({ visible: true }).click()
}

test('@db an event and a challenge ask before their words are lost', async ({ browser }) => {
  test.slow()
  const { context } = await logIn(browser, 'admin')
  const event = String(makeEvent().id)
  const arena = makeArena('ctf').id
  const challenge = String(makeChallenge(arena).id)
  for (const { table, id, address, label } of [
    { table: 'events', id: event, address: `/dashboard/events/${event}/details`, label: 'Text' },
    {
      table: 'challenges',
      id: challenge,
      address: `/dashboard/dristi/${arena}/challenges/${challenge}`,
      label: 'What players read',
    },
  ]) {
    const page = await open(context, address, label)
    const ask = async (work: () => Promise<void>) => {
      await work()
      await expect(question(page)).toBeVisible()
      await question(page).getByRole('button', { name: 'Stay here' }).click()
    }
    const closes = async () => {
      let asked = false
      page.once('dialog', (dialog) => {
        asked = dialog.type() === 'beforeunload'
        void dialog.dismiss()
      })
      await page.close({ runBeforeUnload: true })
      await expect.poll(() => asked || page.isClosed()).toBe(true)
      return !asked
    }
    await add(page, 'Some words.', label)
    await ask(() => goTo(page, '/dashboard/guides'))
    await logOutFromMenu(page)
    const dialog = page.getByRole('dialog', { name: 'Log out without saving?' })
    await expect(dialog).toContainText(
      'What you changed since the last time you saved is lost, also in other tabs.',
    )
    await dialog.getByRole('button', { name: 'Stay logged in' }).click()
    expect(await closes()).toBe(false)

    await page
      .getByRole('main')
      .getByRole('button', { name: /^Save/ })
      .filter({ visible: true })
      .first()
      .click()
    await expect.poll(() => wordsOf(id, table), soon).toContain('Some words.')
    await expect(page.getByText('Saved', { exact: true }).last()).toBeVisible()
    // Saved, so nothing asks.
    await goTo(page, '/dashboard/guides')
    await expect(page.getByRole('heading', { level: 1, name: 'Guides' })).toBeVisible()
    await crash(page)
  }

  const page = await open(context, `/dashboard/events/${event}/details`, 'Text')
  await add(page, ' More.', 'Text')
  await logOutFromMenu(page)
  await page
    .getByRole('dialog', { name: 'Log out without saving?' })
    .getByRole('button', { name: 'Log out', exact: true })
    .click()
  await expect(page).toHaveURL(/\/login/)
  await context.close()
})

test('@db logging out counts the last letter, and other tabs store nothing after it', async ({
  browser,
}) => {
  const { context, person } = await logIn(browser, 'admin')
  const live = makeGuide(person.id, { isLive: true })
  const other = await open(context, `/dashboard/guides/${live}`)
  const page = await open(context, `/dashboard/guides/${live}`)
  const copies = (page: Page) =>
    page.evaluate(() => Object.keys(localStorage).filter((name) => name.includes('words')).length)
  await add(other, ' In the other tab.')
  await expect(status(other, 'on this device only')).toBeVisible()
  await add(page, ' x')
  // At once, before the first copy.
  await logOutFromMenu(page)
  const dialog = page.getByRole('dialog', { name: 'Log out and delete your words?' })
  await expect(dialog).toBeVisible()
  expect(await copies(page)).toBe(2)
  await dialog.getByRole('button', { name: 'Log out and delete' }).click()
  await expect(page).toHaveURL(/\/login/)

  // The other tab starts from scratch, so its words are neither on the screen nor in the memory.
  await expect(other).toHaveURL(/\/login/)
  await expect(other.getByText('In the other tab.')).toHaveCount(0)
  expect(await copies(other)).toBe(0)
  await context.close()
})

test('@db Delete and Copy in the menu, and the sign-up page of an event, ask too', async ({
  browser,
}) => {
  const { context } = await logIn(browser, 'admin')
  const id = String(makeEvent().id)
  const page = await open(context, `/dashboard/events/${id}/details`, 'Text')
  await page.getByLabel('Place', { exact: true }).fill('Another lab')
  const asks = page.getByRole('dialog', { name: 'Go on without saving?' })
  for (const [item, next] of [
    ['Delete', 'Delete this event?'],
    ['Copy to another day', 'Copy to another day'],
  ] as const) {
    await button(page, 'More').click()
    await page.getByRole('menuitem', { name: item }).click()
    await asks.getByRole('button', { name: 'Stay here' }).click()
    await expect(page.getByLabel('Place', { exact: true })).toHaveValue('Another lab')
    await button(page, 'More').click()
    await page.getByRole('menuitem', { name: item }).click()
    await asks.getByRole('button', { name: 'Go on' }).click()
    await expect(page.getByRole('dialog', { name: next })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: next })).toBeHidden()
  }

  await crash(page)
  const signUp = await context.newPage()
  await signUp.goto(`/dashboard/events/${id}/registration`)
  await signUp.getByRole('radio', { name: 'No sign-up needed' }).check({ force: true })
  await goTo(signUp, '/dashboard/guides')
  await expect(question(signUp)).toBeVisible()
  await context.close()
})

test('@db words that were typed before the page works count as not saved', async ({ browser }) => {
  const { context } = await logIn(browser, 'admin')
  const id = String(makeEvent().id)
  const page = await context.newPage()
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await new Promise((done) => setTimeout(done, 1500))
    await route.continue().catch(() => {})
  })
  await page.goto(`/dashboard/events/${id}/details`, { waitUntil: 'commit' })
  await page.getByLabel('Place', { exact: true }).fill('Early lab')
  expect(await page.evaluate(() => 'next' in window)).toBe(false)
  await expect(textOf(page, 'Text')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByLabel('Place', { exact: true })).toHaveValue('Early lab')
  await goTo(page, '/dashboard/guides')
  await expect(question(page)).toBeVisible()
  await context.close()
})

test('@db the first save of a new event holds the form until its own page opens', async ({
  browser,
}) => {
  const { context } = await logIn(browser, 'admin')
  const page = await context.newPage()
  await page.goto('/dashboard/events/new')
  const title = `New ${test.info().project.name} ${run}`
  await titleOf(page).fill(title)
  await page.getByLabel('Date', { exact: true }).fill('2031-05-05')
  await page.getByLabel('Starts', { exact: true }).fill('10:00')
  await page.getByLabel('Ends', { exact: true }).fill('12:00')
  await page.route('**/dashboard/events/new', async (route) => {
    await new Promise((done) => setTimeout(done, 1500))
    await route.continue().catch(() => {})
  })
  await button(page, 'Save the draft').first().click()
  await expect(page.locator('form div[inert]').first()).toBeAttached()
  await expect(page).toHaveURL(/events\/\d+\/details$/, soon)
  await expect(titleOf(page)).toHaveValue(title)
  await goTo(page, '/dashboard/events')
  await page.getByRole('main').getByRole('link', { name: 'New event' }).first().click()
  await expect(page).toHaveURL(/events\/new$/)
  await expect(titleOf(page)).toHaveValue('')
  await expect(page.locator('form > div[inert]').filter({ visible: true })).toHaveCount(0)
  sql(`delete from public.events where title = '${title}'`)
  await context.close()
})

test('@db logging out asks for what another tab has not saved', async ({ browser }) => {
  const { context } = await logIn(browser, 'admin')
  const other = await open(context, `/dashboard/events/${String(makeEvent().id)}/details`, 'Text')
  await other.getByLabel('Place', { exact: true }).fill('A private place')
  const page = await context.newPage()
  await page.goto('/dashboard/guides')
  await logOutFromMenu(page)
  const dialog = page.getByRole('dialog', { name: 'Log out without saving?' })
  await expect(dialog).toContainText('also in other tabs')
  await dialog.getByRole('button', { name: 'Log out', exact: true }).click()
  await expect(page).toHaveURL(/\/login/)
  await expect(other).toHaveURL(/\/login/)
  await context.close()
})
