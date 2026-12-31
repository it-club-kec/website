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

/** The names of what stands out on the right, so a failure says where to look. */
const noOverflow = async (page: Page) =>
  expect(
    await page.evaluate(() =>
      document.documentElement.scrollWidth <= innerWidth
        ? []
        : [...document.querySelectorAll('main *')]
            .filter((one) => one.getBoundingClientRect().right > innerWidth)
            .map(
              (one) =>
                `${one.ariaLabel ?? one.textContent.slice(0, 30)}, ${one.outerHTML.slice(0, 90)}`,
            ),
    ),
  ).toEqual([])

async function open(browser: Browser, role: 'writer' | 'lead_writer', path: string) {
  const context = await browser.newContext()
  const person = await makePerson(role)
  await openSession(context, person, false)
  const page = await context.newPage()
  await page.goto(path)
  return { page, person }
}
const button = (page: Page, name: string) =>
  page.getByRole('main').getByRole('button', { name, exact: true })
/** With a mouse the button shows only while the pointer is on its block. */
async function addNote(page: Page, block: string, words: string) {
  const place = page.locator('.group\\/block').filter({ hasText: block })
  const add = place.getByRole('button', { name: 'Add a note to this block' })
  // When the page still moves, the pointer is off the block again and the button is gone.
  await expect(async () => {
    await place.hover()
    await add.click({ timeout: 1_000 })
  }).toPass()
  await page.getByRole('textbox', { name: 'Your note' }).fill(words)
}
const blocks = [
  { type: 'heading', text: 'Start with easy puzzles' },
  { type: 'text', text: [{ text: 'Seven teams solved the first one in the first hour.' }] },
  { type: 'quote', text: 'The first flag is the one people remember.', name: '', about: '' },
  { type: 'code', title: 'Check a flag', code: 'grep -c "KEC{" flags.txt' },
]
function madeUpPost(author: string, slug: string, more = '') {
  const id =
    sql(`insert into public.posts (kind, slug, title, summary, theme, cover_key, author, author_name, blocks, state)
    values ('article', '${slug}-${run}', 'What we learned ${slug} ${run}', 'Three mistakes and how we fixed them.',
      'story', 'story-color', '${author}', 'Made-up Writer', '${JSON.stringify(blocks)}', 'in_review') returning id`)
  if (more) sql(more.replaceAll('$id', id))
  return id
}

test('@db an article goes back with notes, comes again and is published', async ({ browser }) => {
  const { page: writer, person } = await open(browser, 'writer', '/dashboard')
  const id = madeUpPost(person.id, 'whole-way')
  const name = `What we learned whole-way ${run}`

  const { page: lead } = await open(browser, 'lead_writer', '/dashboard')
  await lead
    .getByRole('link', { name: /^To review \d+\+? waiting$/ })
    .filter({ visible: true })
    .click()
  await expect(lead.getByRole('heading', { name: 'To review', level: 1 })).toBeVisible()
  await lead.goto(`/dashboard/review/${id}`)
  await expect(lead.getByRole('heading', { name })).toBeVisible()

  await addNote(lead, 'Seven teams', 'It was eleven.')
  await button(lead, 'Suggest words').click()
  await lead.getByRole('textbox', { name: 'Better words' }).fill('Eleven teams solved it.')
  await button(lead, 'Save note').click()
  await expect(lead.getByRole('group', { name: /^Fix this, note from/ })).toContainText('eleven')
  await addNote(lead, 'grep', 'A photo of the board would fit here.')
  await lead.getByText('Idea', { exact: true }).click()
  await button(lead, 'Save note').click()
  await expect(lead.getByText('1 to fix, 1 idea.')).toBeVisible()
  await lead.getByRole('textbox', { name: 'A few words to the writer' }).fill('Lovely read.')
  await button(lead, 'Ask for changes').click()
  await expect(lead.getByText('Sent back. The writer gets an email.')).toBeVisible()
  await expect(lead).toHaveURL(/\/dashboard\/review$/)

  await writer.goto(`/dashboard/blog/${id}`)
  await expect(writer.getByText('Lovely read.')).toBeVisible()
  await expect(writer.getByRole('heading', { name: '0 of 2 notes done' })).toBeVisible()
  await button(writer, 'Use it').click()
  await expect(writer.getByRole('heading', { name: '1 of 2 notes done' })).toBeVisible()
  await button(writer, 'Send again').click()
  const question = writer.getByRole('dialog', { name: 'Send it with 1 open note?' })
  await question.getByRole('button', { name: 'Send again' }).click()
  await expect(writer.getByText('Sent to review')).toBeVisible()
  await expect(writer.getByText('In review', { exact: true })).toBeVisible()
  await writer.reload()
  await expect(writer.getByRole('group', { name: /^Fix this/ })).toContainText('Better words used')

  await lead.goto(`/dashboard/review/${id}`)
  await expect(lead.getByText('Second look')).toBeVisible()
  await expect(lead.getByText('Eleven teams solved it.').first()).toBeVisible()
  await button(lead, 'Publish').click()
  await expect(lead.getByText('Published. It is on the site now.')).toBeVisible()
  const page = await (await browser.newContext()).request.get(`/blog/whole-way-${run}`)
  expect(await page.text()).toContain('Eleven teams solved it.')
})

test('@db a save of the writer stops the reviewer, and nothing typed is lost', async ({
  browser,
}) => {
  const { person } = await open(browser, 'writer', '/dashboard')
  const id = madeUpPost(person.id, 'meanwhile')
  const { page } = await open(browser, 'lead_writer', `/dashboard/review/${id}`)
  await page.getByRole('textbox', { name: 'A few words to the writer' }).fill('Lovely read.')
  sql(`update public.posts set title = 'New title ${run}' where id = ${id}`)
  await button(page, 'Publish').click()
  await expect(page.getByText('This article was changed while you were reading')).toBeVisible()
  expect(sql(`select state from public.posts where id = ${id}`)).toBe('in_review')
  await button(page, 'Read the new version').click()
  await expect(page.getByRole('heading', { name: `New title ${run}` })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'A few words to the writer' })).toHaveValue(
    'Lovely read.',
  )
  // Leaving with these words asks first.
  await page.getByRole('link', { name: 'Correct something yourself' }).click()
  await expect(page.getByRole('dialog', { name: 'Leave without saving?' })).toBeVisible()
})

test('@db a writer finds no page to review', async ({ browser }) => {
  const { page } = await open(browser, 'writer', '/dashboard/review')
  await expect(page.getByText('Not part of your role')).toBeVisible()
  await expect(page.getByRole('link', { name: /To review/ })).toHaveCount(0)
})

/** One of each kind of note, and one about a block that is gone. */
const oneOfEach = (state: string, reviewer: string) => `
  insert into public.post_notes (post_id, block, kind, words, better, reviewer) values
    ($id, (select blocks -> 1 from public.posts where id = $id), 'fix', 'It was eleven, not seven.', 'Eleven teams solved it.', '${reviewer}'),
    ($id, (select blocks -> 2 from public.posts where id = $id), 'great', 'The best line. Keep it.', '', '${reviewer}'),
    ($id, '{"id": 99, "type": "heading", "text": "Gone"}', 'idea', 'A photo of the board would fit here.', '', '${reviewer}');
  insert into public.post_reviews (post_id, words, reviewer) select $id, 'Lovely read. Fix one number and it is ready.', '${reviewer}' where '${state}' = 'changes';
  update public.posts set state = '${state}' where id = $id;`

for (const [name, role, state, path] of [
  ['list', 'lead_writer', 'in_review', '/dashboard/review'],
  ['article to read', 'lead_writer', 'in_review', '/dashboard/review/$id'],
  ['article with notes', 'writer', 'changes', '/dashboard/blog/$id'],
] as const) {
  test(`@db the ${name} is clean in both themes, on a small screen and with large text`, async ({
    browser,
  }) => {
    test.slow()
    const { page, person } = await open(browser, role, '/dashboard')
    const problems: string[] = []
    page.on('pageerror', ({ message }) => problems.push(message))
    const id = madeUpPost(person.id, name.replaceAll(' ', '-'), oneOfEach(state, person.id))
    for (const [width, colorScheme] of [
      [1440, 'light'],
      [768, 'light'],
      [390, 'light'],
      [390, 'dark'],
    ] as const) {
      await page.setViewportSize({ width, height: 900 })
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await page.goto(path.replace('$id', id))
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await noOverflow(page)
      if (width === 768) continue
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations.map((one) => [one.id, one.nodes[0]?.html])).toEqual([])
    }
    await page.setViewportSize({ width: 320, height: 700 })
    await page.addStyleTag({ content: 'html { font-size: 200% }' })
    await noOverflow(page)
    expect(problems).toEqual([])
  })
}
