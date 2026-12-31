import type { APIRequestContext } from '@playwright/test'
import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { removePosts } from '../support/posts'
import { openSession } from '../support/sessions'
import { sql, tag } from '../support/sql'

const lists = ['/sitemap.xml', '/feed.xml', '/llms.txt']
const textOf = async (request: APIRequestContext, path: string) => {
  const answer = await request.get(path)
  expect(answer.status(), path).toBe(200)
  return answer.text()
}
/** Without the rows of tests that run at the same time. They end with a random tag and are soon gone. */
const pathsOf = async (request: APIRequestContext) =>
  [...(await textOf(request, '/sitemap.xml')).matchAll(/<loc>([^<]+)/g)]
    .map(([, address]) => new URL(address!).pathname)
    .filter((path) => !isOfATest(path))
const isOfATest = (path: string) => /[0-9a-f]{10}(-|$)/.test(path)

test.skip(({ isMobile }) => isMobile, 'The words and links are the same on a phone.')

test.describe('every public page', () => {
  test.use({ javaScriptEnabled: false })

  test('has one headline, its own title and description, facts that can be read and no dead link', async ({
    page,
    request,
  }) => {
    test.setTimeout(240_000)
    const paths = await pathsOf(request)
    expect(paths).toEqual(expect.arrayContaining(['/', '/events/past-workshop', '/house-rules']))
    expect(paths).toEqual(expect.arrayContaining(['/gallery/talk-night']))
    expect(new Set(paths).size).toBe(paths.length)

    const seen = { title: new Map<string, string>(), description: new Map<string, string>() }
    const links = new Map<string, string>()
    const problems: string[] = []
    for (const path of [...paths, '/guides/topic/beginner', '/blog/topic/all/2']) {
      expect((await page.goto(path))?.status(), path).toBe(200)
      const found = await page.evaluate(() => {
        const content = (name: string) =>
          document.querySelector(name)?.getAttribute('content')?.trim() ?? ''
        return {
          title: document.title,
          description: content('meta[name=description]'),
          robots: content('meta[name=robots]'),
          canonical: document.querySelector<HTMLLinkElement>('link[rel=canonical]')?.href ?? '',
          headlines: document.querySelectorAll('h1').length,
          withoutAlt: document.querySelectorAll('img:not([alt])').length,
          facts: [...document.querySelectorAll('script[type="application/ld+json"]')].map(
            ({ textContent }) => textContent ?? '',
          ),
          links: [...document.links]
            .filter(({ origin }) => origin === location.origin)
            .map(({ pathname }) => pathname),
        }
      })
      if (found.headlines !== 1) problems.push(`${path}: ${found.headlines} headlines`)
      if (found.withoutAlt) problems.push(`${path}: a picture without alt`)
      if (found.robots) problems.push(`${path}: robots says ${found.robots}`)
      if (found.description.length < 40) problems.push(`${path}: short, ${found.description}`)
      if (!found.canonical || new URL(found.canonical).pathname !== path)
        problems.push(`${path}: canonical is ${found.canonical}`)
      for (const name of ['title', 'description'] as const) {
        const other = seen[name].get(found[name])
        if (other) problems.push(`${path} and ${other}: the same ${name}, ${found[name]}`)
        seen[name].set(found[name], path)
      }
      for (const text of found.facts) {
        const { '@context': context, '@graph': graph } = JSON.parse(text)
        expect(context, path).toBe('https://schema.org')
        for (const thing of graph) expect(thing['@type'], path).toBeTruthy()
      }
      for (const link of found.links) if (!links.has(link)) links.set(link, path)
    }
    for (const [link, from] of links) {
      if (isOfATest(link)) continue
      const status = (await request.get(link)).status()
      if (status >= 400) problems.push(`${from}: the link ${link} answers ${status}`)
    }
    expect(problems).toEqual([])
  })
})

/** Only the fields that this file looks at. */
type Facts = {
  '@type': string
  name: string
  headline: string
  startDate: string
  location: { name: string }
  author?: { name: string }
}

test('the facts of a page are the ones a visitor reads there', async ({ page }) => {
  const things = async (path: string) => {
    await page.goto(path)
    const text = await page.locator('script[type="application/ld+json"]').textContent()
    return JSON.parse(text!)['@graph'] as Facts[]
  }
  const types = (list: Facts[]) => list.map((thing) => thing['@type'])
  expect(types(await things('/'))).toEqual(['WebSite', 'Organization'])

  const [event, trail] = await things('/events/past-workshop')
  expect(event).toMatchObject({ '@type': 'Event', name: 'Git basics' })
  expect(event!.startDate).toMatch(/\+05:45$/)
  expect(trail).toMatchObject({ '@type': 'BreadcrumbList' })
  await expect(page.getByRole('main')).toContainText(event!.location.name)

  for (const path of ['/guides/your-first-ctf', '/blog/what-we-learned-running-a-ctf']) {
    const [post] = await things(path)
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { level: 1 })).toHaveText(post!.headline)
    await expect(main.locator('time').first()).toBeVisible()
    if (post!.author) await expect(main).toContainText(post!.author.name)
  }
})

test('answers on a page are the same for programs', async ({ page }) => {
  for (const path of ['/about', '/dristi']) {
    await page.goto(path)
    const texts = await page.locator('script[type="application/ld+json"]').allTextContents()
    const graph = texts.flatMap((text) => JSON.parse(text)['@graph'])
    const list = graph.find((thing) => thing['@type'] === 'FAQPage').mainEntity
    expect(list.length, path).toBeGreaterThan(4)
    for (const { name, acceptedAnswer } of list)
      await expect(page.locator('details').filter({ hasText: name })).toContainText(
        acceptedAnswer.text,
      )
  }
})

test('the icon and the logo are there', async ({ page, request }) => {
  await page.goto('/')
  const icons = await page
    .locator('link[rel=icon], link[rel=apple-touch-icon]')
    .evaluateAll((links) => links.map((link) => (link as HTMLLinkElement).href))
  expect(icons.length).toBe(3)
  for (const path of [...icons, '/favicon.ico', '/art/logo.png'])
    expect((await request.get(path)).headers()['content-type'], path).toMatch(/^image/)
})

test('pages for one person say noindex, and robots.txt does not name them', async ({ request }) => {
  const robots = await textOf(request, '/robots.txt')
  const sitemap = await textOf(request, '/sitemap.xml')
  for (const path of [
    '/cancel-seat',
    '/ticket',
    '/feedback',
    '/certificates/mine',
    '/join/leave',
    '/news/leave',
    '/news/yes',
    '/search',
    '/login',
  ]) {
    expect(await textOf(request, path), path).toMatch(/<meta name="robots" content="noindex/)
    expect(robots).not.toContain(path)
    expect(sitemap).not.toContain(`${path}<`)
  }
  expect(robots).not.toContain('dashboard')
})

test('a build that is not the live site is hidden from search engines as a whole', async ({
  request,
}) => {
  for (const path of ['/', ...lists, '/guides/your-first-ctf/text.md', '/icons.svg'])
    expect((await request.get(path)).headers()['x-robots-tag'], path).toBe('noindex')
})

test('a feed reader finds the feed and can read it', async ({ page, request }) => {
  await page.goto('/blog')
  const link = page.locator('link[rel=alternate][type="application/atom+xml"]')
  await expect(link).toHaveAttribute('href', /\/feed\.xml$/)
  const answer = await request.get('/feed.xml')
  expect(answer.headers()['content-type']).toContain('application/atom+xml')
  expect(answer.headers()['cache-control']).toContain('s-maxage')
  const feed = await page.evaluate(
    (text) => {
      const xml = new DOMParser().parseFromString(text, 'application/xml')
      return {
        isBroken: Boolean(xml.querySelector('parsererror')),
        entries: [...xml.querySelectorAll('entry')].map((entry) => entry.children.length),
        ids: [...xml.querySelectorAll('id')].map(({ textContent }) => textContent ?? ''),
        dates: [...xml.querySelectorAll('published')].map(({ textContent }) => textContent ?? ''),
      }
    },
    await answer.text(),
  )
  expect(feed.isBroken).toBe(false)
  expect(feed.entries.length).toBeGreaterThan(5)
  expect(new Set(feed.entries)).toEqual(new Set([7]))
  // Not the link: that one can change.
  for (const id of feed.ids) expect(id).toMatch(/^tag:[^,]+,2026:(feed|post\/\d+)$/)
  expect(new Set(feed.ids).size).toBe(feed.ids.length)
  expect(feed.dates).toEqual(feed.dates.toSorted().toReversed())
})

test('a guide and an article exist as Markdown too', async ({ page, request }) => {
  for (const path of ['/guides/your-first-ctf', '/blog/what-we-learned-running-a-ctf']) {
    await page.goto(path)
    const link = page.locator('link[rel=alternate][type="text/markdown"]')
    await expect(link).toHaveAttribute('href', new RegExp(`${path}/text\\.md$`))
    const answer = await request.get(`${path}/text.md`)
    expect(answer.headers()['content-type']).toContain('text/markdown')
    expect(answer.headers()['cache-control']).toContain('s-maxage')
    expect(answer.headers().link).toMatch(new RegExp(`${path}>; rel="canonical"`))
    const title = await page.getByRole('heading', { level: 1 }).textContent()
    expect(await answer.text()).toContain(`title: ${title}`)
  }
  for (const path of ['/guides/draft-guide', '/guides/guide-for-later', '/blog/draft-article'])
    expect((await request.get(`${path}/text.md`)).status(), path).toBe(404)
})

test('drafts, planned words and the trash are in no list @db', async ({ request }) => {
  test.setTimeout(240_000)
  const name = `found-${tag()}`
  const posts = [
    ['online', "'published', now(), null"],
    ['draft', "'draft', null, null"],
    ['planned', "'published', now() + interval '1 day', null"],
    ['trash', "'published', now(), now()"],
  ]
  try {
    for (const [state, values] of posts)
      sql(`insert into public.posts
        (kind, slug, title, summary, blocks, author, state, published_at, deleted_at)
        select 'guide', '${name}-${state}', '${name} ${state}', 'x', '[]', user_id, ${values}
        from public.staff_accounts limit 1`)
    // Until the one that is online stands in every list, the others prove nothing.
    for (const path of lists)
      await expect
        .poll(() => textOf(request, path), { timeout: 150_000, intervals: [5_000] })
        .toContain(`${name}-online`)
    for (const path of lists) {
      const text = await textOf(request, path)
      for (const [state] of posts.slice(1)) expect(text).not.toContain(`${name}-${state}`)
    }
    for (const [state] of posts.slice(1))
      for (const path of [`/guides/${name}-${state}`, `/guides/${name}-${state}/text.md`])
        expect((await request.get(path)).status(), path).toBe(404)
  } finally {
    sql(`delete from public.posts where slug like '${name}-%'`)
  }
})

test('files that were asked for too early come with their page @db', async ({ request }) => {
  test.setTimeout(240_000)
  const slug = `found-${tag()}`
  const [guide, event] = [`/guides/${slug}/text.md`, `/events/${slug}/calendar.ics`]
  try {
    sql(`insert into public.posts (kind, slug, title, blocks, author, state, published_at)
      select 'guide', '${slug}', 'Soon online', '[]', user_id, 'published', now() + interval '15 seconds'
      from public.staff_accounts limit 1`)
    sql(`insert into public.events (slug, title, kind, starts_at, ends_at, state)
      values ('${slug}', 'Soon online', 'talk', now() + interval '9 days', now() + interval '10 days', 'draft')`)
    for (const path of [guide, event]) {
      const early = await request.get(path)
      expect(early.status(), path).toBe(404)
      expect(await early.text()).not.toContain('Soon online')
    }
    sql(`update public.events set state = 'published' where slug = '${slug}'`)
    // Nobody saves anything through the website here, so only the clock can bring them.
    for (const path of [guide, event])
      await expect
        .poll(async () => (await request.get(path)).status(), {
          timeout: 150_000,
          intervals: [5_000],
        })
        .toBe(200)
  } finally {
    sql(`delete from public.posts where slug = '${slug}'`)
    sql(`delete from public.events where slug = '${slug}'`)
  }
})

test('the Markdown file goes, comes back and moves together with its guide @db', async ({
  browser,
  request,
}) => {
  test.setTimeout(120_000)
  const run = tag()
  const file = (slug: string) => request.get(`/guides/${slug}/text.md`, { maxRedirects: 0 })
  const statusOf = async (slug: string) => (await file(slug)).status()
  const context = await browser.newContext()
  try {
    const admin = await makePerson('admin')
    const blocks = JSON.stringify([{ type: 'text', text: [{ text: 'Heat the iron.' }] }])
    const id =
      sql(`insert into public.posts (kind, slug, title, summary, blocks, author, state, published_at)
        values ('guide', 'iron-${run}', 'Iron ${run}', 'Hot.', '${blocks}', '${admin.id}', 'published', now())
        returning id`)
    await openSession(context, admin, true)
    const page = await context.newPage()
    await page.goto(`/dashboard/guides/${id}`)
    const press = (name: string) =>
      page.getByRole('main').getByRole('button', { name, exact: true }).click()
    expect(await statusOf(`iron-${run}`)).toBe(200)

    await page.getByRole('button', { name: 'More for this guide' }).click()
    await page.getByRole('menuitem', { name: 'Take off the site' }).click()
    await expect(page.getByText('It is a draft again and not on the site')).toBeVisible()
    await expect.poll(() => statusOf(`iron-${run}`), { timeout: 15_000 }).toBe(404)
    await page.reload()
    await press('Publish')
    await expect(page.getByText('Published. It is on the site now.')).toBeVisible()
    await expect.poll(() => statusOf(`iron-${run}`), { timeout: 15_000 }).toBe(200)

    await page.getByRole('textbox', { name: 'Link' }).fill(`hot-iron-${run}`)
    await press('Update the site')
    await expect(page.getByText('Saved. It is on the site now.')).toBeVisible()
    await expect.poll(() => statusOf(`iron-${run}`), { timeout: 15_000 }).toBe(307)
    expect((await file(`iron-${run}`)).headers().location).toMatch(
      new RegExp(`/guides/hot-iron-${run}/text\\.md$`),
    )
    expect(await statusOf(`hot-iron-${run}`)).toBe(200)
  } finally {
    await context.close()
    removePosts(run)
    removePeople()
  }
})

test('icons get a new address with every change, so no browser keeps the old ones', async ({
  page,
}) => {
  await page.goto('/')
  const icon = page.locator('use[href^="/icons.svg"]').first()
  await expect(icon).toHaveAttribute('href', /^\/icons\.svg\?v=[0-9a-f]{8}#/)
})

test('every mascot finds its drawing, at an address that changes when a drawing does', async ({
  page,
  request,
}) => {
  await page.goto('/parts/cards')
  const parts = await page
    .locator('use[href^="/art/yak/"]')
    .evaluateAll((all) => [...new Set(all.map((one) => one.getAttribute('href') ?? ''))])
  const files = Map.groupBy(parts, (part) => part.split('#')[0] ?? '')
  expect(files.size).toBeGreaterThan(20)
  for (const [file, uses] of files) {
    expect(file).toMatch(/\?v=[0-9a-f]{8}$/)
    const drawing = await (await request.get(file)).text()
    for (const use of uses) expect(drawing, use).toContain(`id="${use.split('#')[1]}"`)
  }
})
