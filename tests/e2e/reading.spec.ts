import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { awake, expect, test } from '../support/browser'
import { sql, tag } from '../support/sql'

const addresses = [
  '/guides',
  '/guides/topic/beginner',
  '/guides/your-first-ctf',
  '/blog',
  '/blog/topic/all/2',
  '/blog/what-we-learned-running-a-ctf',
  '/house-rules',
  '/search',
]
/** In the made-up data, but not published or not yet. */
const hidden = [
  '/guides/draft-guide',
  '/guides/guide-for-later',
  '/blog/draft-article',
  '/blog/article-in-review',
  '/draft-page',
]
const cards = (page: Page) => page.getByRole('main').getByRole('article')
const width = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth)

const made: string[] = []
/** A post for one test, at the end of every list. It is removed after the test. */
function makePost(kind: 'guide' | 'article', words: string, blocks: object[]) {
  const slug = `made-${tag()}`
  const [text, json] = [words, JSON.stringify(blocks)].map((one) => one.replaceAll("'", "''"))
  made.push(slug)
  sql(`insert into public.posts (kind, slug, title, summary, blocks, author, state, published_at)
    select '${kind}', '${slug}', '${text}', '${text}', '${json}', user_id, 'published', '2001-01-01'
    from public.staff_accounts limit 1`)
  return `/${kind === 'guide' ? 'guides' : 'blog'}/${slug}`
}
test.afterEach(() => {
  for (const slug of made.splice(0)) sql(`delete from public.posts where slug = '${slug}'`)
})

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`accessibility, ${colorScheme}`, () => {
    test.use({ colorScheme, contextOptions: { reducedMotion: 'reduce' } })
    for (const path of addresses) {
      test(`${path} has one headline and no problems`, async ({ page }) => {
        await page.goto(path)
        await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
        const { violations } = await new AxeBuilder({ page }).analyze()
        expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.target}`)).toEqual([])
      })
    }
  })
}

test('nothing is wider than a 320 px screen, also with text at 200%', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  for (const path of addresses) {
    await page.goto(path)
    expect(await width(page), path).toBeLessThanOrEqual(320)
    await page.addStyleTag({ content: 'html { font-size: 32px }' })
    expect(await width(page), `${path}, large text`).toBeLessThanOrEqual(320)
  }
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('a topic shows only its own posts', async ({ page }) => {
    await page.goto('/guides')
    const all = await cards(page).count()
    await page.getByRole('link', { name: 'Design', exact: true }).click()
    await expect(page).toHaveURL('/guides/topic/design')
    await expect(page).toHaveTitle('Guides: Design | KEC IT Club')
    await expect(page.getByRole('link', { name: 'Design', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(await cards(page).count()).toBeGreaterThan(0)
    expect(await cards(page).count()).toBeLessThan(all)
  })

  test('older articles are on the next page, and none is there twice', async ({ page }) => {
    await page.goto('/blog')
    const titles = () => cards(page).getByRole('heading').allTextContents()
    const first = await titles()
    await page.getByRole('link', { name: 'Next page' }).click()
    await expect(page).toHaveURL('/blog/topic/all/2')
    const second = await titles()
    expect(second.length).toBeGreaterThan(0)
    expect(new Set([...first, ...second]).size).toBe(first.length + second.length)
  })

  test('a wrong address answers 404 the first time, with the whole screen', async ({ page }) => {
    // The saved answers know only this one.
    const never = process.env.SUPABASE_REPLAY ? 'no-such-thing' : `never-${Date.now()}`
    for (const path of [
      `/${never}`,
      `/guides/${never}`,
      `/blog/${never}`,
      `/blog/topic/${never}`,
    ]) {
      expect((await page.goto(path))?.status(), path).toBe(404)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.getByRole('main').locator('use[href*=flashlight]').first()).toBeAttached()
      await expect(page).toHaveTitle('Page not found | KEC IT Club')
      expect(await page.locator('meta[name=robots]').first().getAttribute('content')).toBe(
        'noindex',
      )
    }
  })
})

test('what is not published is nowhere', async ({ request }) => {
  for (const path of hidden) {
    const response = await request.get(path)
    expect(response.status(), path).toBe(404)
    expect(await response.text(), path).not.toMatch(/Nobody may see/)
  }
  for (const path of ['/sitemap.xml', '/guides', '/blog', '/']) {
    const text = await (await request.get(path)).text()
    for (const address of hidden) expect(text, `${address} in ${path}`).not.toContain(address)
  }
})

test('HTML in an article shows as plain words and never runs @db', async ({ page }) => {
  const attack =
    '</script><script>window.attacked=1</script><img src=x onerror="window.attacked=1">'
  const text = [{ text: attack, bold: true }]
  const blocks = [
    { type: 'text', text: [...text, { text: 'a safe link', link: '/guides' }] },
    { type: 'heading', text: attack },
    { type: 'list', ordered: true, items: [text] },
    { type: 'quote', text: attack, name: attack.slice(0, 60), about: 'about' },
    { type: 'code', title: 'code', code: attack },
    { type: 'image', mediaId: 1, caption: attack },
    { type: 'note', tone: 'danger', title: 'note', text: attack },
    { type: 'question', question: attack, answer: attack },
    { type: 'text', text: [{ text: 'a bad link', link: 'javascript:window.attacked=1' }] },
  ]
  expect((await page.goto(makePost('article', attack, blocks)))?.status()).toBe(200)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(attack)
  await expect(page).toHaveTitle(`${attack} | KEC IT Club`)
  await expect(page.getByRole('main').getByRole('heading', { level: 2 }).first()).toHaveText(attack)
  await expect(page.getByRole('link', { name: 'a safe link' })).toBeVisible()
  expect(await page.evaluate(() => 'attacked' in window)).toBe(false)
  await expect(page.locator('[href^="javascript:"], [onerror], img[src=x]')).toHaveCount(0)
})

test('a very long word or link in any block stays on a small screen @db', async ({ page }) => {
  const long = `https://example.com/${'long'.repeat(20)}`
  const blocks = [
    { type: 'text', text: [{ text: long }] },
    { type: 'heading', text: long },
    { type: 'heading', text: `${long}2` },
    { type: 'list', ordered: false, items: [[{ text: long }]] },
    { type: 'quote', text: long, name: long.slice(0, 60), about: long.slice(0, 60) },
    { type: 'code', title: 'code', code: long },
    { type: 'image', mediaId: 1, caption: long },
    { type: 'note', tone: 'info', title: long, text: long },
    { type: 'question', question: long, answer: long },
  ]
  await page.setViewportSize({ width: 320, height: 640 })
  for (const kind of ['guide', 'article'] as const) {
    await page.goto(makePost(kind, long, blocks))
    await page.getByRole('group').locator('summary').click()
    expect(await width(page), kind).toBeLessThanOrEqual(320)
    await page.addStyleTag({ content: 'html { font-size: 32px }' })
    expect(await width(page), `${kind}, large text`).toBeLessThanOrEqual(320)
  }
})

test('every block keeps the line breaks of its writer @db', async ({ page }) => {
  const lines = (name: string) => `${name} one\n${name} two`
  await page.goto(
    makePost('article', 'Lines', [
      { type: 'text', text: [{ text: lines('text') }] },
      { type: 'list', ordered: false, items: [[{ text: lines('list') }]] },
      { type: 'quote', text: lines('quote'), name: '', about: '' },
      { type: 'note', tone: 'info', title: 'Note', text: lines('note') },
      { type: 'question', question: 'Question', answer: lines('answer') },
    ]),
  )
  await page.getByText('Question').click()
  await expect(page.getByText('answer two')).toBeInViewport({ ratio: 1 })
  const shown = await page.getByRole('main').innerText()
  for (const name of ['text', 'list', 'quote', 'note', 'answer'])
    expect(shown).toContain(lines(name))
})

test('old addresses move, and a browser does not remember it', async ({ request }) => {
  const moves = { '/notices': '/events', '/notices/3': '/events', '/members': '/team' }
  for (const [from, to] of Object.entries(moves)) {
    const response = await request.get(from, { maxRedirects: 0 })
    expect(response.status(), from).toBe(307)
    expect(response.headers().location, from).toBe(to)
  }
  const outside = await request.get('//example.com', { maxRedirects: 0 })
  expect(outside.headers().location ?? '').not.toMatch(/^(https?:)?\/\/example/)
})

test('every guide, article and written page in the sitemap opens', async ({ request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text()
  const paths = [...sitemap.matchAll(/<loc>([^<]+)/g)].map(([, url]) => new URL(url!).pathname)
  const mine = paths.filter((path) => /^\/(guides|blog|house-rules)/.test(path))
  expect(mine.length).toBeGreaterThan(10)
  for (const path of mine) expect((await request.get(path)).status(), path).toBe(200)
  expect(await (await request.get('/robots.txt')).text()).toContain('/sitemap.xml')
})

test('a shared link shows the title, the words and a picture', async ({ page, request }) => {
  await page.goto('/blog/what-we-learned-running-a-ctf')
  const meta = (name: string) => page.locator(`meta[property="og:${name}"]`).getAttribute('content')
  expect(await meta('title')).toBe('What we learned running a CTF')
  expect(await meta('description')).toBe(
    'Three mistakes and how we fixed them. An article from KEC IT Club.',
  )
  const address = await page.locator('link[rel=canonical]').getAttribute('href')
  expect(address).toMatch(/^https?:\/\/[^/]+\/blog\/what-we-learned-running-a-ctf$/)
  const picture = await request.get(new URL((await meta('image'))!).pathname)
  expect(picture.headers()['content-type']).toBe('image/png')
})

test('a step in the contents leads to its heading', async ({ page }) => {
  await page.goto('/guides/your-first-ctf')
  const contents = page.getByRole('navigation', { name: 'On this page' })
  await contents.getByRole('link', { name: 'Decode it' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: '3. Decode it' })).toBeInViewport()
  await expect(contents.getByRole('link', { name: 'Decode it' })).toHaveAttribute(
    'aria-current',
    'location',
  )
})

test.describe('on this page', () => {
  test.skip(({ isMobile }) => isMobile, 'the list stands beside the text only on a wide screen')
  const contents = (page: Page) => page.getByRole('navigation', { name: 'On this page' })
  const marked = (page: Page) => contents(page).locator('[aria-current=location]')

  test('the step someone clicks is the marked one', async ({ page }) => {
    await page.goto('/guides/your-first-ctf')
    for (const height of [900, 2400]) {
      await page.setViewportSize({ width: 1440, height })
      for (const step of ['Read the challenge twice', 'Submit the flag', 'Decode it']) {
        await contents(page).getByRole('link', { name: step }).click()
        await page.waitForTimeout(200)
        await expect(marked(page), `${step}, ${height} px`).toHaveText(step)
      }
    }
  })

  test('many short steps: the marked one follows the click and then the reader @db', async ({
    page,
  }) => {
    const steps = Array.from({ length: 24 }, (_, index) => [
      { type: 'heading', text: `Do part ${index + 1}` },
      { type: 'text', text: [{ text: 'One short line.' }] },
    ])
    const address = makePost('guide', 'Many steps', steps.flat())
    await page.setViewportSize({ width: 1440, height: 700 })
    await page.goto(`${address}#section-do-part-9`)
    await expect(marked(page)).toHaveText('Do part 9')
    const step = (part: number) =>
      contents(page).getByRole('link', { name: `Do part ${part}`, exact: true })
    for (const part of [2, 14, 24, 23]) {
      await contents(page)
        .getByRole('link', { name: `Do part ${part}`, exact: true })
        .click()
      await page.waitForTimeout(200)
      await expect(marked(page)).toHaveText(`Do part ${part}`)
      await expect(marked(page)).toBeInViewport({ ratio: 1 })
    }
    await step(12).click()
    await expect(marked(page)).toHaveText('Do part 12')
    const place = await step(14).boundingBox()
    await step(14).click()
    await expect(marked(page)).toHaveText('Do part 14')
    expect(await step(14).boundingBox(), 'the list stays under the pointer').toEqual(place)
    await page.mouse.move(1000, 400)
    await page.mouse.wheel(0, -10_000)
    await expect(marked(page)).toHaveText('Do part 1')
    const { height } = (await marked(page).boundingBox())!
    expect(height).toBeGreaterThanOrEqual(44)
  })
})

test('an article can be shared', async ({ page }) => {
  await page.addInitScript(() => {
    const copied: string[] = []
    Object.assign(window, { copied })
    navigator.clipboard.writeText = async (text) => void copied.push(text)
  })
  await page.goto('/blog/your-first-api')
  await page.getByRole('button', { name: 'Copy the link' }).click()
  await expect(page.getByText('Copied')).toBeVisible()
  const copied = await page.evaluate(() => (window as unknown as { copied: string[] }).copied)
  expect(copied[0]).toMatch(/^https?:\/\/[^/]+\/blog\/your-first-api$/)
  await expect(page.getByRole('link', { name: /^Share on LinkedIn/ })).toHaveAttribute(
    'href',
    `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(copied[0]!)}`,
  )
})

test.describe('search', () => {
  const state = (page: Page) => page.getByRole('main').getByRole('heading', { level: 2 })

  test('says what to do when nothing or one letter was typed', async ({ page }) => {
    await page.goto('/search')
    await expect(state(page)).toHaveText('What are you looking for?')
    await page.goto('/search?q=a')
    await expect(state(page)).toHaveText('One more letter')
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex')
  })

  test('finds a guide from the guides page with the keyboard @db', async ({ page }) => {
    await page.goto('/guides')
    await page.getByRole('searchbox', { name: 'Search the site' }).fill('python')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/search?q=python')
    await expect(page.getByRole('searchbox')).toHaveValue('python')
    await expect(page.getByText('3 results')).toBeVisible()
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.map(({ id }) => id)).toEqual([])
    await page.getByRole('link', { name: 'Set up Python' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Set up Python')
  })

  test('C++ finds the letter c, not every word that starts with one @db', async ({ page }) => {
    await page.goto(`/search?q=${encodeURIComponent('C++')}`)
    const results = page.getByRole('main').getByRole('article')
    // It shows the command "grep -c".
    await expect(results.filter({ hasText: 'What we learned running a CTF' })).toHaveCount(1)
    await expect(results.filter({ hasText: 'Laptop clinic' })).toHaveCount(0)
  })

  test('shows what someone typed as plain words @db', async ({ page }) => {
    const typed = '"><script>document.title="broken"</script>'
    await page.goto(`/search?q=${encodeURIComponent(typed)}`)
    await expect(state(page)).toHaveText('Nothing found')
    await expect(page.getByRole('searchbox')).toHaveValue(typed)
    await expect(page).toHaveTitle('Search | KEC IT Club')
  })

  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false })
    test('results show, and no button that cannot work @db', async ({ page }) => {
      await page.goto('/search?q=python')
      await expect(page.getByText('3 results')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Clear the search' })).toBeHidden()
    })
  })

  test('slows down one visitor after sixty searches in a minute @db', async ({ request }) => {
    const visitor = { 'x-real-ip': `test-${Date.now()}-${test.info().project.name}` }
    const search = async (from: Record<string, string>) =>
      (await request.get('/search?q=python', { headers: from })).text()
    for (let round = 0; round < 6; round++) {
      const pages = await Promise.all(Array.from({ length: 10 }, () => search(visitor)))
      for (const text of pages) expect(text).not.toContain('Slow down')
    }
    expect(await search(visitor)).toContain('Slow down')
    expect(await search({ 'x-real-ip': `${visitor['x-real-ip']}-other` })).toContain('3<!-- -->')
  })
})

test('a hard word explains itself, once, and Escape closes it without leaving the page', async ({
  page,
  isMobile,
}) => {
  await page.goto('/guides/git-in-ten-minutes')
  const word = page.getByRole('main').getByRole('button', { name: 'branch', exact: true })
  await expect(word).toHaveCount(1)
  const meaning = page.getByRole('tooltip').filter({ hasText: 'Your own copy of a project' })
  await expect(meaning).toBeHidden()
  await awake(word)
  if (isMobile) await word.tap()
  else await word.hover()
  await expect(meaning).toBeInViewport({ ratio: 1 })
  await expect(word).toHaveAccessibleDescription(/Your own copy of a project/)
  await page.keyboard.press('Escape')
  await expect(meaning).toBeHidden()
  await expect(page).toHaveURL(/git-in-ten-minutes$/)
})
