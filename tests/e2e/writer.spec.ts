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
  sql(`delete from public.media where alt like '%-${run}'`)
  removePeople()
})

let count = 0
/** A guide of a new writer, open in the editor. */
async function openGuide(
  browser: Browser,
  blocks: object[],
  size?: { width: number; height: number },
) {
  const context = await browser.newContext(size && { viewport: size })
  const person = await makePerson('writer')
  await openSession(context, person, false)
  const slug = `writer-${++count}-${test.info().project.name}-${run}`
  const id = sql(`insert into public.posts (kind, slug, title, summary, author, blocks)
    values ('guide', '${slug}', 'Made up', 'Short.', '${person.id}', $b$${JSON.stringify(blocks)}$b$) returning id`)
  const page = await context.newPage()
  await page.goto(`/dashboard/guides/${id}`)
  const text = page.getByRole('textbox', { name: 'Steps', exact: true })
  await expect(text).toBeVisible()
  return {
    id,
    page,
    text,
    save: async () => {
      await page.getByRole('main').getByRole('button', { name: 'Save', exact: true }).click()
      await expect(page.getByText('Saved', { exact: true }).last()).toBeVisible()
      return JSON.parse(sql(`select blocks from public.posts where id = ${id}`)) as Saved[]
    },
  }
}
type Saved = { id: number; type: string; [field: string]: unknown }
const bare = (blocks: Saved[]) => blocks.map((block) => ({ ...block, id: undefined }))
const line = (words: string) => ({ type: 'text', text: [{ text: words }] })
const paste = (page: Page, data: Record<string, string>) =>
  page.evaluate((all) => {
    const clipboardData = new DataTransfer()
    for (const [type, value] of Object.entries(all)) clipboardData.setData(type, value)
    const event = new Event('paste', { bubbles: true, cancelable: true })
    // Firefox takes no data for an event that a script makes.
    Object.defineProperty(event, 'clipboardData', { value: clipboardData })
    document.activeElement!.dispatchEvent(event)
  }, data)

test('@db a guide is written with the keyboard only', async ({ browser }) => {
  const { page, text, save } = await openGuide(browser, [])
  await text.focus()
  await page.keyboard.type('## Make a folder')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Run **this** in `bash`:')
  await page.keyboard.press('Enter')
  await page.keyboard.type('/')
  const list = page.getByRole('listbox', { name: 'Add something' })
  await expect(list.getByRole('option')).toHaveCount(8)
  await expect(list.getByRole('option', { name: 'Step' })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.type('co')
  await page.keyboard.press('Enter')
  await expect(list).toHaveCount(0)
  await page.keyboard.type('mkdir my-page')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.type('/note')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Save often.')
  expect(bare(await save())).toEqual([
    { type: 'heading', text: 'Make a folder' },
    {
      type: 'text',
      text: [
        { text: 'Run ' },
        { text: 'this', bold: true },
        { text: ' in ' },
        { text: 'bash', code: true },
        { text: ':' },
      ],
    },
    { type: 'code', title: '', code: 'mkdir my-page' },
    { type: 'note', tone: 'info', title: 'Good to know', text: 'Save often.' },
  ])
  // Tab goes on to the buttons, so nobody is caught in the text.
  await text.focus()
  await page.keyboard.press('Tab')
  await expect(text).not.toBeFocused()
  await page.context().close()
})

test('@db words get their look and a link from the bar', async ({ browser, isMobile }) => {
  const { page, text, save } = await openGuide(browser, [line('Read the rules first.')])
  await text.getByText('Read the rules first.').click()
  await page.keyboard.press('ControlOrMeta+a')
  const bar = page.getByRole('toolbar').filter({ visible: true })
  await bar.getByRole('button', { name: 'Bold' }).click()
  await expect(bar.getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'true')
  await bar.getByRole('button', { name: 'Link' }).click()
  await page.getByRole('textbox', { name: 'Address' }).fill('not an address')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Write the whole address')).toBeVisible()
  await page.getByRole('textbox', { name: 'Address' }).fill('example.com/rules')
  await page.keyboard.press('Enter')
  expect(bare(await save())).toEqual([
    {
      type: 'text',
      text: [{ text: 'Read the rules first.', bold: true, link: 'https://example.com/rules' }],
    },
  ])
  if (isMobile) await expect(bar).toBeInViewport()
  await page.context().close()
})

test('@db parts move with their number, by keyboard, by menu and by hand', async ({
  browser,
  isMobile,
}) => {
  const blocks = [
    { id: 1, type: 'heading', text: 'First' },
    { id: 2, ...line('Below the first') },
    { id: 3, type: 'heading', text: 'Second' },
    { id: 4, ...line('Below the second') },
  ]
  const { page, text, save } = await openGuide(browser, blocks)
  const ids = async () => (await save()).map(({ id }) => id)
  await text.getByText('Second', { exact: true }).click()
  await page.keyboard.press('Alt+Shift+ArrowUp')
  expect(await ids()).toEqual([3, 4, 1, 2])
  await text.getByText('Second', { exact: true }).click()
  await page
    .getByRole('button', { name: 'More for Step: Second' })
    .filter({ visible: true })
    .click()
  await page.getByRole('menuitem', { name: 'Move down' }).filter({ visible: true }).click()
  expect(await ids()).toEqual([1, 2, 3, 4])
  if (!isMobile) {
    await text.getByText('Below the second').hover()
    const from = (await page
      .getByRole('button', { name: 'Move Text: Below the second' })
      .boundingBox())!
    const to = (await text.getByText('First', { exact: true }).boundingBox())!
    await page.mouse.move(from.x + 5, from.y + 5)
    await page.mouse.down()
    await page.mouse.move(from.x + 5, to.y + 2, { steps: 5 })
    await page.mouse.up()
    expect(await ids()).toEqual([4, 1, 2, 3])
  }
  await page.context().close()
})

test('@db pasted text keeps its parts, says what it lost, and undo takes it back', async ({
  browser,
}) => {
  const { page, text, save } = await openGuide(browser, [line('Before')])
  await text.getByText('Before').click()
  await page.keyboard.press('End')
  await paste(page, {
    'text/plain': 'x',
    'text/html':
      '<h2>Pasted</h2><p>Some <b>bold</b> words</p><img src="https://other.example/a.png" alt="Our lab"><table><tr><td>a</td><td>b</td></tr></table>',
  })
  await expect(page.getByText('A table became a list.')).toBeVisible()
  await expect(
    page.getByRole('alert').getByText('Add this picture yourself. (Our lab)'),
  ).toBeVisible()
  await expect(text.getByRole('button', { name: 'Choose a picture' })).toBeVisible()
  await paste(page, { 'text/plain': '## From Markdown\n\n- one\n- two' })
  const saved = await save()
  expect(saved.map(({ type }) => type)).toEqual([
    'text',
    'heading',
    'text',
    // The words of the picture that nobody added yet.
    'text',
    'list',
    'heading',
    'list',
  ])
  expect(new Set(saved.map(({ id }) => id)).size).toBe(7)
  await text.focus()
  await page.keyboard.press('ControlOrMeta+z')
  await page.keyboard.press('ControlOrMeta+z')
  expect(bare(await save())).toEqual([line('Before')])
  await page.context().close()
})

test('@db a pasted picture asks for its words and lands in Media', async ({ browser }) => {
  const { page, text, save } = await openGuide(browser, [])
  await text.focus()
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const pen = canvas.getContext('2d')!
    pen.fillStyle = `rgb(${[1, 2, 3].map(() => Math.floor(Math.random() * 255)).join()})`
    pen.fillRect(0, 0, 64, 64)
    const blob = await new Promise<Blob>((done) =>
      canvas.toBlob((made) => done(made!), 'image/png'),
    )
    const clipboardData = new DataTransfer()
    clipboardData.items.add(new File([blob], 'image.png', { type: 'image/png' }))
    const event = new Event('paste', { bubbles: true, cancelable: true })
    // Firefox takes no data for an event that a script makes.
    Object.defineProperty(event, 'clipboardData', { value: clipboardData })
    document.activeElement!.dispatchEvent(event)
  })
  const dialog = page.getByRole('dialog', { name: 'Choose a picture' })
  await dialog.getByRole('textbox', { name: 'What does it show?' }).fill(`A square-${run}`)
  await dialog.getByRole('button', { name: 'Upload' }).click()
  await expect(text.getByRole('img', { name: `A square-${run}` })).toBeVisible()
  await page.keyboard.type('Our square')
  expect(bare(await save())).toEqual([
    { type: 'image', mediaId: expect.any(Number), caption: 'Our square' },
  ])
  await page.context().close()
})

test('@db Markdown and back keeps everything, also the numbers', async ({ browser }) => {
  const blocks = [
    { id: 1, type: 'heading', text: 'First' },
    { id: 2, type: 'quote', text: 'Read it.', name: 'Ada', about: 'Speaker' },
    { id: 3, type: 'question', question: 'Why?', answer: 'So.' },
  ]
  const { page, text, save } = await openGuide(browser, blocks)
  await page.getByText('Markdown', { exact: true }).click()
  const box = page.getByRole('textbox', { name: 'Steps as Markdown' })
  await expect(box).toHaveValue(/^---\ntitle: Made up\nsummary: Short.\n/)
  const typed = (await box.inputValue())
    .replace('title: Made up', 'title: New name')
    .replace('First', 'First step')
  await box.fill(`${typed}\n| a |\n| - |\n`)
  // Saved right away, so the save itself has to read the box.
  const saved = await save()
  expect(saved.map(({ id, type }) => [id, type])).toEqual([
    [1, 'heading'],
    [2, 'quote'],
    [3, 'question'],
    [expect.any(Number), 'list'],
  ])
  expect(saved[1]).toEqual(blocks[1])
  await expect(page.getByText('A table became a list.')).toBeVisible()
  // The box is read again a moment after the last letter, and that must not take the words away.
  await page.waitForTimeout(700)
  await expect(page.getByText('A table became a list.')).toBeVisible()
  await page.getByText('Write', { exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue('New name')
  await expect(text.getByText('First step')).toBeVisible()
  await page.context().close()
})

test('@db Nepali letters that are still being put together are left alone', async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Only Chromium lets a test put letters together.')
  const { page, text, save } = await openGuide(browser, [])
  await text.focus()
  const keyboard = await page.context().newCDPSession(page)
  for (const now of ['क', 'क्', 'क्ल', 'क्लब']) {
    await keyboard.send('Input.imeSetComposition', {
      text: now,
      selectionStart: now.length,
      selectionEnd: now.length,
    })
  }
  await keyboard.send('Input.insertText', { text: 'क्लब' })
  await page.keyboard.press('Enter')
  await page.keyboard.type('- ')
  await keyboard.send('Input.imeSetComposition', { text: 'न', selectionStart: 1, selectionEnd: 1 })
  await keyboard.send('Input.insertText', { text: 'नमस्ते' })
  expect(bare(await save())).toEqual([
    line('क्लब'),
    { type: 'list', ordered: false, items: [[{ text: 'नमस्ते' }]] },
  ])
  await page.context().close()
})

test('@db the longest article is fast to type in', async ({ browser }) => {
  const { page, text, id } = await openGuide(browser, [])
  sql(`update public.posts set blocks = (select jsonb_agg(jsonb_build_object('type', 'text', 'text',
    jsonb_build_array(jsonb_build_object('text', 'Part ' || n || '. ' || repeat('Some more words to read. ', 20)))))
    from generate_series(1, 299) n) where id = ${id}`)
  await page.reload()
  await text.getByText('Part 150.').click()
  await page.keyboard.type('warm up')
  const start = Date.now()
  await page.keyboard.type('a'.repeat(60))
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(done)))
  const each = (Date.now() - start) / 60
  console.warn(`${each.toFixed(1)} ms for a letter`)
  expect(each).toBeLessThan(50)
  await page.context().close()
})

test('@db the writer is clean in both themes, on a small screen and with large text', async ({
  browser,
}) => {
  test.setTimeout(90_000)
  const { page, text } = await openGuide(browser, [
    { type: 'heading', text: 'Averylongwordwithoutanyspaceinsideitatallreally' },
    line('Some words'),
    { type: 'list', ordered: true, items: [[{ text: 'one', code: true }]] },
    { type: 'code', title: 'Terminal', code: `echo ${'x'.repeat(200)}` },
    { type: 'quote', text: 'Read it.', name: '', about: '' },
    ...['info', 'success', 'warning', 'danger'].map((tone) => ({
      type: 'note',
      tone,
      title: 'Hi',
      text: 'You',
    })),
    { type: 'question', question: 'Why?', answer: 'So.' },
  ])
  const check = async () => {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      const { violations } = await new AxeBuilder({ page }).analyze()
      // The arrow keys scroll the list while the cursor stays in the text. This rule cannot see that.
      const isList = (id: string, html: string) =>
        id === 'scrollable-region-focusable' && html.includes('role="listbox"')
      expect(
        violations.flatMap(({ id, nodes }) =>
          nodes.filter(({ html }) => !isList(id, html)).map(({ html }) => [id, html]),
        ),
      ).toEqual([])
    }
  }
  // After the window changed, an open list finds its place one frame later.
  const fits = () =>
    expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth), {
        timeout: 1_000,
      })
      .toBeLessThanOrEqual(0)
  await text.getByText('Some words').click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('/')
  await expect(page.getByRole('listbox')).toBeVisible()
  await check()
  await page.setViewportSize({ width: 320, height: 640 })
  await fits()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'About', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Link' })).toBeVisible()
  await check()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'About', exact: true })).toBeFocused()
  await page.getByText('Markdown', { exact: true }).click()
  await fits()
  await check()
  await page.getByRole('button', { name: 'How to write Markdown here' }).click()
  await check()
  await page.keyboard.press('Escape')
  await page.getByText('Write', { exact: true }).click()
  await page.setViewportSize({ width: 640, height: 640 })
  await page.addStyleTag({ content: 'html { font-size: 200% }' })
  await fits()
  await page.context().close()
})

const status = (page: Page, words: string | RegExp) =>
  page.getByRole('main').locator('p:not(.sr-only, [aria-hidden])').filter({ hasText: words })
const saved = { timeout: 10_000 }

test('@db a new guide saves itself, also after the network was gone, and the page stays', async ({
  browser,
}) => {
  const context = await browser.newContext()
  const person = await makePerson('writer')
  await openSession(context, person, false)
  const page = await context.newPage()
  await page.goto('/dashboard/guides/new')
  const title = page.getByRole('textbox', { name: 'Title', exact: true })
  const text = page.getByRole('textbox', { name: 'Steps', exact: true })
  await title.fill(`By itself ${test.info().project.name} ${run}`)
  await page.getByRole('textbox', { name: 'What you can do after reading' }).fill('Short.')
  await text.click()
  await page.keyboard.type('One ')
  await expect(status(page, /^Saved$/)).toBeVisible(saved)
  await expect(page).toHaveURL(/guides\/\d+$/)
  const id = new URL(page.url()).pathname.split('/').at(-1)
  const words = () => sql(`select blocks from public.posts where id = ${id}`)
  // The page was not built again, so the cursor is where it was.
  await page.keyboard.type('two ')
  await expect.poll(words, saved).toContain('One two')

  await context.setOffline(true)
  await page.keyboard.type('three')
  await expect(status(page, 'No connection.')).toBeVisible(saved)
  await context.setOffline(false)
  await expect.poll(words, saved).toContain('One two three')
  expect(
    sql(`select count(*) from private.activity where table_name = 'posts' and row_id = '${id}'`),
  ).toBe('1')
  expect(
    await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes('words'))),
  ).toEqual([])

  await page.getByRole('main').getByRole('button', { name: 'Send to review' }).click()
  await expect(page.getByText('Sent to review')).toBeVisible()
  await page.reload()
  await expect(text).toContainText('One two three')
  await context.close()
})

test('@db words on a live guide wait on the device until a button sends them', async ({
  browser,
}) => {
  const context = await browser.newContext()
  const person = await makePerson('admin')
  await openSession(context, person, true)
  const slug = `live-${test.info().project.name}-${run}`
  const id =
    sql(`insert into public.posts (kind, slug, title, summary, author, state, published_at, blocks)
    values ('guide', '${slug}', 'Live', 'Short.', '${person.id}', 'published', now(),
      '[{"id":1,"type":"text","text":[{"text":"On the site."}]}]') returning id`)
  const page = await context.newPage()
  await page.goto(`/dashboard/guides/${id}`)
  const text = page.getByRole('textbox', { name: 'Steps', exact: true })
  await text.click()
  await page.keyboard.press('End')
  await page.keyboard.type(' And more.')
  await expect(status(page, 'on this device only')).toBeVisible()
  await page.waitForTimeout(3_500)
  const words = () => sql(`select blocks from public.posts where id = ${id}`)
  expect(words()).not.toContain('And more')

  // A crash asks nothing. The next page of the same person offers the words.
  await page.close({ runBeforeUnload: false })
  sql(`update public.posts set summary = 'New from somebody else.' where id = ${id}`)
  const next = await context.newPage()
  await next.goto(`/dashboard/guides/${id}`)
  await next.getByRole('button', { name: 'Bring them back' }).click()
  await expect(next.getByRole('textbox', { name: 'Steps', exact: true })).toContainText('And more.')
  await expect(next.getByText('New from somebody else.').first()).toBeAttached()
  expect(words()).not.toContain('And more')
  await next.getByRole('button', { name: 'Update the site' }).click()
  await expect(next.getByText('Saved. It is on the site now.')).toBeVisible()
  expect(words()).toContain('And more')
  await next.reload()
  await expect(next.getByRole('textbox', { name: 'Steps', exact: true })).toBeVisible()
  await expect(next.getByRole('button', { name: 'Bring them back' })).toHaveCount(0)
  await context.close()
})

test('@db somebody else was faster: nothing is written over, and both versions are kept', async ({
  browser,
}) => {
  const { page, text, id } = await openGuide(browser, [line('First words.')])
  sql(
    `update public.posts set blocks = '[{"id":1,"type":"text","text":[{"text":"Theirs."}]}]' where id = ${id}`,
  )
  await text.click()
  await page.keyboard.type('Mine. ')
  await expect(status(page, 'Somebody else changed this.')).toBeVisible(saved)
  expect(sql(`select blocks from public.posts where id = ${id}`)).toContain('Theirs.')
  await expect(text).toContainText('Mine.')
  await page.getByRole('main').getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('You both changed: text.')).toBeVisible()
  await expect(text).toContainText('Mine.')
  await page.context().close()
})

test('@db a Markdown file is opened, dropped, copied and downloaded', async ({ browser }) => {
  const { page, text, save } = await openGuide(browser, [])
  const choose = async (name: string) => {
    const button = page.getByRole('button', { name, exact: true })
    if (await button.isVisible()) return button.click()
    await page.getByRole('button', { name: 'More for this text' }).click()
    await page.getByRole('menuitem', { name }).click()
  }
  const file = (words: string) => ({
    name: 'solder.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(words),
  })
  const input = page.locator('input[type=file][accept*=".md"]')
  // The part that reads Markdown loads after the page.
  await expect(async () => {
    await input.setInputFiles(
      file(
        '---\ntitle: Solder a cable\nsummary: Fix it.\nlevel: beginner\ncolour: red\n---\n\n## Heat\n\nHot. [Bad](javascript:alert(1)) <script>alert(1)</script>\n\n- a\n  - b\n',
      ),
    )
    await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue(
      'Solder a cable',
      { timeout: 500 },
    )
  }).toPass()
  await expect(text.getByRole('heading', { name: 'Heat' })).toBeVisible()
  const list = page.getByRole('main').getByRole('alert')
  await expect(list).toContainText('colour')
  await expect(list).toContainText('Line 10')
  const saved = await save()
  expect(saved.map(({ type }) => type)).toEqual(['heading', 'text', 'list'])
  expect(JSON.stringify(saved)).not.toMatch(/javascript:|<script/)

  const waiting = page.waitForEvent('download')
  await choose('Download')
  const download = await waiting
  expect(download.suggestedFilename()).toBe('solder-a-cable.md')
  const stream = await download.createReadStream()
  let words = ''
  for await (const part of stream) words += String(part)
  expect(words).toMatch(/^---\ntitle: Solder a cable\nsummary: Fix it.\n/)

  // Something is there already, so a dropped file asks first.
  const drop = (content: string) =>
    text.evaluate((element, words) => {
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(new File([words], 'new.md', { type: 'text/markdown' }))
      const { x, y } = element.getBoundingClientRect()
      element.dispatchEvent(
        new DragEvent('drop', {
          dataTransfer,
          bubbles: true,
          cancelable: true,
          clientX: x + 5,
          clientY: y + 5,
        }),
      )
    }, content)
  await drop('Only this.')
  const dialog = page.getByRole('dialog').filter({ visible: true })
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(text).toContainText('Hot.')
  await drop('> '.repeat(5_000) + 'deep')
  await dialog.getByRole('button').last().click()
  await expect(text).toContainText('Hot.')
  await expect(page.getByRole('main').getByRole('alert').first()).toBeVisible()
  await page.context().close()
})
