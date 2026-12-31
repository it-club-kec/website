import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cacheLife, cacheTag } from 'next/cache'
import { challengeBySlug } from '@/features/dristi/queries'
import * as events from '@/features/events/queries'
import * as gallery from '@/features/gallery/queries'
import * as home from '@/features/home/queries'
import * as people from '@/features/people/queries'
import * as posts from '@/features/posts/queries'
import * as search from '@/features/search/queries'
import * as site from '@/features/site/queries'
import { life } from '@/lib/cache'

vi.mock('next/cache', () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }))

const hour = 60 * 60 * 1000
const fromNow = (ms: number) => new Date(Date.now() + ms).toISOString()
const asked: { url: URL; cache: RequestCache | undefined }[] = []

/** Stands in for the database, which gives these rows to every question. */
function databaseHas(rows: object[]) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    asked.push({ url: new URL(String(input)), cache: init?.cache })
    const one = new Headers(init?.headers).get('accept')?.includes('pgrst.object')
    return Response.json(one ? (rows[0] ?? {}) : rows)
  })
}

beforeEach(() => databaseHas([]))
afterEach(() => {
  asked.length = 0
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

type Expected = { tags: string[]; life: object | string; limits?: string[] }
const reads: Record<string, [() => Promise<unknown>, Expected]> = {
  publishedEvents: [
    () => events.publishedEvents(),
    { tags: ['events', 'opening', 'media'], life: life.clock, limits: ['limit=200'] },
  ],
  eventsHeld: [
    () => events.eventsHeld(),
    { tags: ['events', 'opening', 'media'], life: life.clock, limits: ['limit=200'] },
  ],
  eventBySlug: [
    () => events.eventBySlug('x'),
    { tags: ['event:x', 'opening', 'media'], life: life.clock, limits: ['schedule.limit=100'] },
  ],
  publishedPosts: [
    () => posts.publishedPosts('guide'),
    { tags: ['posts:guide', 'media'], life: life.clock, limits: ['limit=200'] },
  ],
  postBySlug: [
    () => posts.postBySlug('article', 'x'),
    { tags: ['post:article:x', 'media'], life: life.clock },
  ],
  clubYears: [
    () => people.clubYears(),
    { tags: ['people'], life: life.edits, limits: ['limit=50'] },
  ],
  clubYear: [
    () => people.clubYear('26-27'),
    {
      tags: ['people', 'year:26-27', 'media'],
      life: life.faces,
      limits: ['members.limit=200'],
    },
  ],
  teamSize: [() => people.teamSize(), { tags: ['people'], life: life.edits, limits: ['limit=50'] }],
  publishedAlbums: [
    () => gallery.publishedAlbums(),
    {
      tags: ['albums', 'events', 'media'],
      life: life.faces,
      limits: ['limit=200', 'first.limit=1', 'ready.limit=500'],
    },
  ],
  clubLife: [
    () => home.clubLife(),
    { tags: ['club-life', 'albums', 'media'], life: life.faces, limits: ['limit=3'] },
  ],
  albumBySlug: [
    () => gallery.albumBySlug('x'),
    { tags: ['album:x', 'events', 'media'], life: life.faces, limits: ['photos.limit=500'] },
  ],
  publishedPages: [
    () => site.publishedPages(),
    { tags: ['pages'], life: life.edits, limits: ['limit=100'] },
  ],
  pageBySlug: [() => site.pageBySlug('x'), { tags: ['page:x', 'media'], life: life.edits }],
  currentNotices: [
    () => site.currentNotices(),
    { tags: ['notices'], life: life.clock, limits: ['limit=10'] },
  ],
  homeStrip: [() => site.homeStrip(), { tags: ['home-strip'], life: life.clock }],
  siteSettings: [() => site.siteSettings(), { tags: ['site-settings'], life: life.clock }],
  footerLinks: [() => site.footerLinks(), { tags: ['site-settings', 'pages'], life: life.edits }],
  redirects: [
    () => site.redirects(),
    { tags: ['redirects'], life: life.edits, limits: ['limit=1000'] },
  ],
  searchSite: [
    () => search.searchSite('python'),
    { tags: ['events', 'posts:guide', 'posts:article', 'people', 'pages'], life: 'minutes' },
  ],
}

test('every public read is in the list below', () => {
  const all = [events, gallery, home, people, posts, search, site].flatMap((file) =>
    Object.keys(file),
  )
  expect(Object.keys(reads).sort()).toEqual(all.sort())
})

test.each(Object.entries(reads))('%s: tags, life and limits', async (_, [read, expected]) => {
  await read()
  expect(vi.mocked(cacheTag).mock.calls.flat()).toEqual(expected.tags)
  expect(new Set(vi.mocked(cacheLife).mock.calls.flat())).toEqual(new Set([expected.life]))
  const limits = [...asked[0]!.url.searchParams].filter(([name]) => /(^|\.)limit$/.test(name))
  expect(limits.map((pair) => pair.join('=')).sort()).toEqual((expected.limits ?? []).sort())
  // Next would keep the answer for the next build, and nothing could remove it from there.
  expect(new Set(asked.map(({ cache }) => cache))).toEqual(new Set(['no-store']))
})

test('a removed photo is gone within an hour, all else stays open through a long outage', () => {
  expect(life.faces.expire).toBe(60 * 60)
  expect(life.clock.expire).toBe(7 * 24 * 60 * 60)
  expect(life.edits.expire).toBe(7 * 24 * 60 * 60)
})

test('events that took place are counted, without Dristi itself, cancelled and later ones', async () => {
  const event = { slug: 'x', kind: 'workshop', cancelled_at: null, ends_at: fromNow(2 * hour) }
  const began = fromNow(-hour)
  databaseHas([
    { ...event, starts_at: began },
    { ...event, starts_at: began, kind: 'games' },
    { ...event, starts_at: began, kind: 'festival' },
    { ...event, starts_at: began, cancelled_at: began },
    { ...event, starts_at: fromNow(hour) },
  ])
  expect(await events.eventsHeld()).toBe(2)
})

describe('addresses', () => {
  const open: [string, (slug: string) => Promise<unknown>][] = [
    ['event', events.eventBySlug],
    ['post', (slug) => posts.postBySlug('guide', slug)],
    ['year', people.clubYear],
    ['album', gallery.albumBySlug],
    ['page', site.pageBySlug],
    ['challenge', challengeBySlug],
  ]
  test.each(open)('%s: one that cannot exist is not looked up', async (_, bySlug) => {
    for (const slug of ['a'.repeat(20_000), '', 'A', 'a b', '../a', 'a--b', 'a,b', 'ä', 'a\n'])
      expect(await bySlug(slug)).toBeNull()
    expect(asked).toEqual([])
    expect(cacheTag).not.toHaveBeenCalled()
  })

  test('a page may lie under another one', async () => {
    await site.pageBySlug('rules/ctf-night')
    expect(asked[0]?.url.searchParams.get('slug')).toBe('eq.rules/ctf-night')
  })
})

describe('nothing planned is in the page before its time', () => {
  const strip = { shown: true, message: 'Soon', label: null, empty_text: 'Nothing', ends_at: null }
  test.each([
    ['an hour before', fromNow(hour), null, null],
    ['an hour after the start', fromNow(-hour), null, 'Soon'],
    ['an hour before the end', null, fromNow(hour), 'Soon'],
    ['an hour after the end', null, fromNow(-hour), null],
    ['without dates', null, null, 'Soon'],
  ])('home strip, %s', async (_, starts_at, ends_at, text) => {
    databaseHas([{ ...strip, starts_at, ends_at }])
    const shown = await site.homeStrip()
    expect(shown?.message?.text ?? null).toBe(text)
    expect(shown?.emptyText).toBe('Nothing')
  })

  test.each([true, false])('home strip, no row for visitors and shown is %s', async (shown) => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) =>
      String(input).includes('/home_strip_base?')
        ? Response.json({ shown, empty_text: 'Nothing' })
        : Response.json([]),
    )
    expect(await site.homeStrip()).toEqual(shown ? { message: null, emptyText: 'Nothing' } : null)
  })

  test('a home strip that is switched off gives nothing at all', async () => {
    databaseHas([{ ...strip, shown: false, starts_at: null }])
    expect(await site.homeStrip()).toBeNull()
  })

  const link = 'https://forms.gle/made-up-example'
  test.each([
    ['an hour before', fromNow(hour), null],
    ['an hour after', fromNow(-hour), link],
    ['without an opening time', null, link],
  ])('Google Form, %s', async (_, opens_at, shown) => {
    databaseHas([{ slug: 'x', registration: 'google', google_form_url: link, opens_at }])
    const [event] = await events.publishedEvents()
    expect(event?.registration).toMatchObject({ googleFormUrl: shown, opensAt: opens_at })
  })
})
