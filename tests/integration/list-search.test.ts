import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import { eventsForStaff } from '@/features/events/staff'
import { albumsForStaff } from '@/features/gallery/staff'
import { findInRequests, findInWaiting } from '@/features/joining/find'
import { findRequests, findWaiting } from '@/features/joining/staff'
import { findInMessages } from '@/features/messages/find'
import { findMessages } from '@/features/messages/staff'
import { postsToReview } from '@/features/posts/review-queries'
import { staffPosts } from '@/features/posts/staff-queries'
import { staffNotices } from '@/features/site/notice-staff'
import { oldAddresses, staffPages } from '@/features/site/page-staff'
import { findInAccounts } from '@/features/staff/find'
import { staffPeople } from '@/features/staff/people'
import { requireStaff } from '@/lib/auth/staff'
import { anyStaff } from '@/lib/auth/staff'
import { searchWords } from '@/lib/search-words'
import { logIn, logInWithApp, makePerson, removePeople, sql } from '../support/people'
import { address, makeEvent, mine, removeMine } from '../support/registrations'
import { tag } from '../support/sql'

const now = Date.now()
const run = tag()
const admin = await makePerson('admin')
const writer = await makePerson('writer')
const other = await makePerson('writer')

afterAll(() => {
  sql(`delete from public.posts where slug like '%-${run}';
    delete from public.albums where slug like '%-${run}';
    delete from public.notices where title like '%-${run}';
    delete from public.pages where slug like '%-${run}';
    delete from public.redirects where from_path like '%-${run}'`)
  removeMine()
  removePeople()
})

const event = (title: string, set: Record<string, string> = {}) =>
  makeEvent({ set: { title: `'${title}'`, ...set } })
/** Every made up event has the tag of this run in its slug, so nothing else is found. */
const events = async (words: string, list: Parameters<typeof eventsForStaff>[0] = 'all') =>
  (await eventsForStaff(list, 1, now, searchWords(`${words} ${mine}`))).rows
    .map(({ title }) => title)
    .sort()

describe('events', () => {
  beforeAll(async () => {
    event('Git 100% _easy_', { place: `'Block A, (room) 2'`, kind: `'workshop'` })
    event('Git 100 seasy', {
      place: `'C:\\lab [3]*'`,
      starts_at: `'2031-12-31T18:20:00Z'`,
      ends_at: `'2032-01-01T10:00:00Z'`,
    })
    event('नेपाली कार्यशाला', { state: `'draft'`, kind: `'other'` })
    event('Git gone', { deleted_at: 'now()' })
    await logInWithApp(admin)
  })

  test('are found by parts of words in any order, without capital letters', async () => {
    expect(await events('EAS gi')).toEqual(['Git 100 seasy', 'Git 100% _easy_'])
    expect(await events('block easy')).toEqual(['Git 100% _easy_'])
    expect(await events('block seasy')).toEqual([])
    expect(await events('workshop')).toEqual(['Git 100% _easy_'])
  })

  test('are found by Nepali letters, also from the middle of a word', async () => {
    expect(await events('शाला')).toEqual(['नेपाली कार्यशाला'])
    expect(await events('नेपा कार्य')).toEqual(['नेपाली कार्यशाला'])
  })

  test('are found by their year in Nepal', async () => {
    // 18:20 in London is 00:05 of the next year in Kathmandu.
    expect(await events('2032')).toEqual(['Git 100 seasy'])
    expect(await events('2031')).toEqual([])
  })

  test.each([
    ['%', ['Git 100% _easy_']],
    ['100%', ['Git 100% _easy_']],
    ['_', ['Git 100% _easy_']],
    ['\\', ['Git 100 seasy']],
    ['*', ['Git 100 seasy']],
    ['[3]', ['Git 100 seasy']],
    ['(room)', ['Git 100% _easy_']],
    [',', ['Git 100% _easy_']],
    ['a,', ['Git 100% _easy_']],
    ['.', []],
    ['.*', []],
    ['"', []],
    ['title.neq.x', []],
    ['),(', []],
    ['***:', []],
    ['\0', ['Git 100 seasy', 'Git 100% _easy_', 'नेपाली कार्यशाला'].sort()],
  ])('read %j as a normal letter', async (words, titles) => {
    expect(await events(words)).toEqual(titles)
  })

  test('stay inside the filter, also in the trash', async () => {
    expect(await events('git')).toHaveLength(2)
    expect(await events('git', 'draft')).toEqual([])
    expect(await events('git', 'trash')).toEqual(['Git gone'])
  })

  test('come in pages with their count, and a page behind the last is empty', async () => {
    for (let n = 0; n < 21; n++) event(`Many ${n}`)
    const words = `many ${mine}`
    const first = await eventsForStaff('all', 1, now, words)
    expect(first).toMatchObject({ total: 21, pages: 2 })
    expect(first.rows).toHaveLength(20)
    expect((await eventsForStaff('all', 2, now, words)).rows).toHaveLength(1)
    expect((await eventsForStaff('all', 9, now, words)).rows).toEqual([])
  })
})

describe('guides and articles', () => {
  const post = (author: string, title: string, state: string, name: string) =>
    sql(`insert into public.posts (kind, slug, title, theme, state, author, author_name, published_at)
      values ('guide', '${tag()}-${run}', '${title}', 'how-to', '${state}', '${author}', '${name}', now())`)
  const found = async (words: string, before?: string) =>
    staffPosts({ staff: await requireStaff(anyStaff), kind: 'guide', words, before })

  beforeAll(() => {
    post(writer.id, 'Mine', 'draft', 'Sample Writer')
    post(other.id, 'Not mine', 'draft', 'Other Writer')
    post(other.id, 'Not mine but on the site', 'published', 'Other Writer')
  })

  test('a writer finds only their own, whatever they type', async () => {
    await logIn(writer)
    expect((await found(run)).rows.map(({ title }) => title)).toEqual(['Mine'])
    expect((await found(`other ${run}`)).rows).toEqual([])
    expect((await found(`${run} "),author_name.imatch.("`)).rows).toEqual([])
  })

  test('who publishes finds them by the author and the topic', async () => {
    await logInWithApp(admin)
    expect((await found(`other how ${run}`)).total).toBe(2)
    const review = await postsToReview('all', 0, `other ${run}`)
    expect(review).toMatchObject({ total: 1, rows: [{ title: 'Not mine but on the site' }] })
    expect((await postsToReview('all', 5, `other ${run}`)).rows).toEqual([])
  })

  test('the older part of a long answer goes on where the first one ended', async () => {
    sql(`insert into public.posts (kind, slug, title, author, updated_at) select 'guide', 'long-' || n || '-${run}',
      'Long ' || n, '${other.id}', now() - n * interval '1 minute' from generate_series(1, 35) n`)
    const first = await found(`long ${run}`)
    expect([first.rows.length, first.total]).toEqual([30, 35])
    const older = await found(`long ${run}`, first.next!)
    expect([older.rows.length, older.total, older.next]).toEqual([5, undefined, null])
  })
})

test('albums, notices, pages and old addresses are found by what the list shows', async () => {
  sql(`insert into public.albums (slug, title, held_on) values ('a-${run}', 'Lab day', '2031-01-01');
    insert into public.notices (title, message, starts_at, ends_at) values ('Labs -${run}', 'Come on Friday', '2031-02-01', '2031-02-02');
    insert into public.pages (slug, title) values ('rules-${run}', 'Club rules');
    insert into public.redirects (from_path, to_path) values ('/events/old-${run}', '/events/new')`)
  await logInWithApp(admin)
  expect((await albumsForStaff('all', 1, `lab 2031 ${run}`)).total).toBe(1)
  expect((await albumsForStaff('all', 1, `lab 2030 ${run}`)).total).toBe(0)
  expect((await staffNotices(undefined, now, 0, `friday 2031 ${run}`)).total).toBe(1)
  expect((await staffNotices('draft', now, 9, run)).notices).toEqual([])
  expect(await staffPages(undefined, `RULES ${run}`)).toHaveLength(1)
  expect((await oldAddresses(0, `new old-${run}`)).total).toBe(1)
  expect((await oldAddresses(0, `newer old-${run}`)).total).toBe(0)
})

describe('people', () => {
  const [first, second] = [address(), address()]
  beforeAll(() => {
    sql(`insert into public.join_requests (name, email, message, state) values
        ('Sample_One 100%', '${first}', 'I like (code)', 'declined'), ('नमुना शर्मा', '${second}', '', 'new');
      insert into public.messages (name, email, body) values ('Sample Two', '${first}', 'A question, with 50%');
      insert into public.join_waiting_list (email) values ('${first}')`)
  })

  test('are found by name, email and words, with special signs as letters', async () => {
    await logInWithApp(admin)
    expect((await findRequests(`${mine} (CODE) one`)).answered).toMatchObject([{ email: first }])
    expect((await findRequests(`${mine} शर्मा`)).requests).toMatchObject([{ email: second }])
    expect((await findRequests(`${mine} e%e`)).found).toBe(0)
    expect((await findMessages(`${mine} 50% question,`)).rows).toMatchObject([
      { name: 'Sample Two' },
    ])
    expect((await findWaiting(first)).people).toMatchObject([{ email: first, told: false }])
    expect((await staffPeople('accounts', 0, 50, writer.email)).people).toMatchObject([
      { userId: writer.id },
    ])
    expect((await staffPeople('accounts', 0, 50, `${writer.email} maintainer`)).total).toBe(0)
  })

  test('are found only by who may see the list, and the words never go into a log', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    await logIn(writer)
    const finders = [findInRequests, findInWaiting, findInMessages, findInAccounts]
    for (const find of finders) {
      expect(await find({ words: first })).toMatchObject({ ok: false, problem: 'not_allowed' })
    }
    for (const ask of [findRequests, findWaiting, findMessages]) {
      await expect(ask(first)).rejects.toMatchObject({ code: '42501' })
    }
    await logInWithApp(admin)
    for (const find of finders) expect(await find({ words: ' \0 ' })).toMatchObject({ ok: false })
    expect(await findInMessages({ words: `  ${first} ` })).toMatchObject({
      ok: true,
      data: { words: first, found: 1 },
    })
    expect(JSON.stringify(log.mock.calls)).not.toContain(first)
    log.mockRestore()
  })
})
