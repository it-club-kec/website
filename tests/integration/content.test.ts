import { randomInt } from 'node:crypto'
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import { eventBySlug, publishedEvents } from '@/features/events/queries'
import { albumBySlug, publishedAlbums } from '@/features/gallery/queries'
import { clubYear, clubYears } from '@/features/people/queries'
import { yearName } from '@/features/people/year-name'
import { postBySlug, publishedPosts } from '@/features/posts/queries'
import { searchSite } from '@/features/search/queries'
import { currentNotices } from '@/features/site/queries'
import type { Role } from '@/lib/auth/staff'
import { publicDb } from '@/lib/db/public'
import { sessionDb } from '@/lib/db/session'
import { logIn, makePerson, passSecondStep, removePeople, sql, tag } from '../support/people'
import { everyRead, openEverywhere } from '../support/reads'
import { browser } from '../support/request'

const run = tag()
const shown = `shown-${run}`
const word = `zq${run}`
const hiddenSlugs = ['draft', 'review', 'deleted', 'future'].map((name) => `${name}-${run}`)
// Older than any real year, so a page that shows the newest one never picks these.
const someYear = (first: number) => `${first}${randomInt(10)}-${randomInt(10, 100)}`
const [year, draftYear] = [someYear(0), someYear(1)]
let author: string

/** Each table gets one row that everybody may see and one for every reason to hide a row. */
beforeAll(async () => {
  author = (await makePerson('writer')).id
  sql(`
    insert into public.media (owner, bucket, path, alt, width, height, state, deleted_at) values
      ('${author}', 'site', 'test/${shown}.webp', '${shown}', 800, 450, 'ready', null),
      ('${author}', 'site', 'test/draft-${run}.webp', 'draft-${run}', null, null, 'pending', null),
      ('${author}', 'site', 'test/deleted-${run}.webp', 'deleted-${run}', 800, 450, 'ready', now()),
      ('${author}', 'gallery', 'test/gallery-${run}.webp', 'gallery-${run}', 800, 450, 'ready', null);

    insert into public.events (slug, title, kind, cover_id, cover_key, starts_at, ends_at, state, deleted_at)
    select s.slug, '${word} ' || s.slug, 'talk', (select id from public.media where alt = s.cover), 'talk-color',
      now() + interval '1 day', now() + interval '2 days', s.state, s.deleted_at
    from (values ('${shown}', '${shown}', 'published', null::timestamptz), ('draft-${run}', null, 'draft', null),
      ('deleted-${run}', null, 'published', now()), ('cover-${run}', 'deleted-${run}', 'published', null)) s(slug, cover, state, deleted_at);
    insert into public.event_schedule (event_id, starts_at, title)
    select id, starts_at + n * interval '1 hour', slug || n from public.events, generate_series(3, 1, -1) n where slug like '%-${run}';

    insert into public.posts (kind, slug, title, level, author, state, published_at, deleted_at, blocks)
    select k, s.slug, '${word} ' || s.slug, 'beginner', '${author}', s.state, s.published_at, s.deleted_at,
      (select jsonb_agg(jsonb_build_object('type', 'image', 'mediaId', id, 'caption', alt) order by id) from public.media where alt like '%-${run}')
    from unnest(array['guide', 'article']) k, (values
      ('${shown}', 'published', now() - interval '1 day', null::timestamptz), ('draft-${run}', 'draft', null, null),
      ('review-${run}', 'in_review', null, null), ('deleted-${run}', 'published', now() - interval '1 day', now()),
      ('future-${run}', 'published', now() + interval '1 day', null)) s(slug, state, published_at, deleted_at);

    insert into public.pages (slug, title, state, deleted_at) values
      ('${shown}', '${word} ${shown}', 'published', null), ('draft-${run}', '${word} draft-${run}', 'draft', null),
      ('deleted-${run}', '${word} deleted-${run}', 'published', now());

    insert into public.notices (title, message, starts_at, ends_at, state, deleted_at) values
      ('${shown}', 'x', now() - interval '1 day', now() + interval '1 day', 'published', null),
      ('draft-${run}', 'x', now() - interval '1 day', now() + interval '1 day', 'draft', null),
      ('deleted-${run}', 'x', now() - interval '1 day', now() + interval '1 day', 'published', now()),
      ('future-${run}', 'x', now() + interval '1 day', now() + interval '2 days', 'published', null),
      ('ended-${run}', 'x', now() - interval '2 days', now() - interval '1 day', 'published', null);

    insert into public.albums (slug, title, held_on, agreed, state, deleted_at) values
      ('${shown}', '${shown}', '2020-01-01', true, 'published', null), ('draft-${run}', 'draft-${run}', '2020-01-01', false, 'draft', null),
      ('deleted-${run}', 'deleted-${run}', '2020-01-01', true, 'published', now());
    insert into public.photos (album_id, media_id, sort_order)
    select a.id, m.id, -m.id from public.albums a, public.media m where a.slug like '%-${run}' and m.alt like '%-${run}';

    insert into public.club_years (slug, state) values ('${year}', 'published'), ('${draftYear}', 'draft');
    insert into public.people (name, photo_id) values ('${word} ${shown}', (select id from public.media where alt = '${shown}')), ('${word} draft-${run}', null);
    insert into public.year_members (year_id, person_id, title, team_group)
    select y.id, p.id, case y.slug when '${year}' then 'shown' else 'draft' end || '-${run}', 'Test' from public.club_years y, public.people p
    where p.name like '${word} %' and (y.slug = '${draftYear}' or (y.slug = '${year}' and p.name like '%shown%'));
  `)
})

afterAll(() => {
  sql(`delete from public.club_years where slug in ('${year}', '${draftYear}');
    delete from public.people where name like '${word} %';
    delete from public.albums where slug like '%-${run}';
    delete from public.notices where title like '%-${run}';
    delete from public.pages where slug like '%-${run}';
    delete from public.posts where slug like '%-${run}';
    delete from public.events where slug like '%-${run}';
    delete from public.media where alt like '%-${run}'`)
  removePeople()
})
afterEach(() => vi.restoreAllMocks())

const nameColumn = {
  media: 'alt',
  events: 'slug',
  event_schedule: 'title',
  posts: 'slug',
  pages: 'slug',
  notices: 'title',
  albums: 'slug',
  people: 'name',
  year_members: 'title',
} as const

/** These rows have no name of their own, so they take the one of their event or album. */
const namesOf = (query: string) =>
  JSON.parse(sql(`select json_object_agg(id, slug) from (${query}) row`)) as Record<string, string>
const kindOf = (name: string) => name.replace(`${word} `, '').split('-')[0]!
const kindsOf = (names: string[]) => [...new Set(names.map(kindOf))].sort()

/** What the database itself answers to this person, sorted into kinds of rows. */
async function seenBy(db: Pick<typeof publicDb, 'from'>) {
  const seen: Record<string, string[]> = {}
  for (const [table, column] of Object.entries(nameColumn)) {
    const { data, error } = await db
      .from(table as 'events')
      .select(column as 'slug')
      .like(column, `%-${run}%`)
    if (error) throw error
    seen[table] = kindsOf(data.map((row) => Object.values(row)[0]!))
  }
  const events = namesOf(`select id, slug from public.events where slug like '%-${run}'`)
  const seats = await db
    .from('event_seats')
    .select('event_id')
    .in('event_id', Object.keys(events).map(Number))
  seen.event_seats = kindsOf((seats.data ?? []).map((row) => events[row.event_id]!))
  const albums = namesOf(`select id, slug from public.albums where slug like '%-${run}'`)
  const photos = await db
    .from('photos')
    .select('album_id')
    .in('album_id', Object.keys(albums).map(Number))
  seen.photos = kindsOf((photos.data ?? []).map((row) => albums[row.album_id]!))
  const years = await db.from('club_years').select('slug').in('slug', [year, draftYear])
  seen.years = (years.data ?? []).map(({ slug }) => slug).sort()
  return seen
}

const visitorSees = {
  media: ['gallery', 'shown'],
  events: ['cover', 'shown'],
  event_schedule: ['cover', 'shown'],
  posts: ['shown'],
  pages: ['shown'],
  notices: ['shown'],
  albums: ['shown'],
  photos: ['shown'],
  event_seats: ['cover', 'shown'],
  people: ['shown'],
  year_members: ['shown'],
  years: [year],
}
/** Pictures of the public site come without a login. With one, they would tell who uploaded them. */
const strangerSees = { ...visitorSees, media: [] }
const staffSees = {
  media: ['deleted', 'draft', 'gallery', 'shown'],
  events: ['cover', 'deleted', 'draft', 'shown'],
  event_schedule: ['cover', 'deleted', 'draft', 'shown'],
  posts: ['shown'],
  pages: ['deleted', 'draft', 'shown'],
  notices: ['deleted', 'draft', 'ended', 'future', 'shown'],
  albums: ['deleted', 'draft', 'shown'],
  photos: ['deleted', 'draft', 'shown'],
  event_seats: ['cover', 'deleted', 'draft', 'shown'],
  people: ['draft', 'shown'],
  year_members: ['draft', 'shown'],
  years: [year, draftYear],
}
const adminSees = { ...staffSees, posts: ['deleted', 'draft', 'future', 'review', 'shown'] }

describe('what the database gives to each role', () => {
  test('a visitor', async () => expect(await seenBy(publicDb)).toEqual(visitorSees))

  test.each<[string, Role | null, 'active' | 'pending' | 'disabled', object]>([
    ['a waiting account', null, 'pending', strangerSees],
    ['a switched-off admin', 'admin', 'disabled', strangerSees],
    ['a writer, but no writing of others', 'writer', 'active', staffSees],
    ['a maintainer, but no writing of others', 'maintainer', 'active', staffSees],
    ['an admin without the second step', 'admin', 'active', strangerSees],
  ])('%s', async (_, role, status, expected) => {
    await logIn(await makePerson(role, status))
    expect(await seenBy(await sessionDb())).toEqual(expected)
  })

  test('an admin with the second step', async () => {
    await logIn(await makePerson('admin'))
    await passSecondStep()
    expect(await seenBy(await sessionDb())).toEqual(adminSees)
  })

  test('a writer sees their own draft and sets its level', async () => {
    const writer = await makePerson('writer')
    sql(
      `insert into public.posts (kind, slug, title, author) values ('guide', 'own-${run}', 'x', '${writer.id}')`,
    )
    await logIn(writer)
    const db = await sessionDb()
    expect((await seenBy(db)).posts).toEqual(['own', 'shown'])
    const save = (level: string) =>
      db.from('posts').update({ level }).eq('slug', `own-${run}`).select('level')
    expect((await save('advanced')).data).toEqual([{ level: 'advanced' }])
    expect((await save('easy')).error?.message).toContain('posts_level_check')
  })
})

describe('the public functions', () => {
  const nothingHidden = async () => {
    const answers = JSON.stringify([
      await everyRead(),
      await searchSite(word),
      ...(await Promise.all(hiddenSlugs.map((slug) => searchSite(slug)))),
    ])
    expect([...hiddenSlugs, `ended-${run}`].filter((slug) => answers.includes(slug))).toEqual([])
    expect(answers.includes(shown)).toBe(true)
    for (const slug of hiddenSlugs) expect(await openEverywhere(slug)).toEqual(Array(6).fill(null))
    expect(await clubYear(draftYear)).toBeNull()
  }

  test('never show a hidden row', nothingHidden)

  test('do not change when an admin is logged in', async () => {
    await logIn(await makePerson('admin'))
    await passSecondStep()
    await nothingHidden()
    browser.cookies.clear()
  })

  test('show the visible row in every list and by its address', async () => {
    const [event, guide, article, , page, album] = await openEverywhere(shown)
    expect([event, guide, article, page, album].map((one) => one?.slug)).toEqual(
      Array(5).fill(shown),
    )
    expect(guide?.level).toBe('beginner')
    const has = (list: { slug: string }[]) => list.some(({ slug }) => slug === shown)
    expect(has(await publishedEvents())).toBe(true)
    expect(has(await publishedPosts('guide'))).toBe(true)
    expect(has(await publishedPosts('article'))).toBe(true)
    expect(has(await publishedAlbums())).toBe(true)
    expect((await currentNotices()).map(({ title }) => title)).toContain(shown)
    expect((await clubYears()).map(({ name }) => name)).toContain(yearName(year))
    expect((await searchSite(word)).map(({ kind }) => kind).sort()).toEqual([
      'article',
      'event',
      'event',
      'guide',
      'page',
      'person',
    ])
  })

  test('a post appears when its time comes', async () => {
    const at = (time: string) =>
      sql(`update public.posts set published_at = ${time} where slug = 'future-${run}'`)
    expect(await postBySlug('guide', `future-${run}`)).toBeNull()
    at(`now()`)
    expect(await postBySlug('guide', `future-${run}`)).not.toBeNull()
    at(`now() + interval '1 day'`)
  })

  test('an uploaded picture wins, and a deleted one falls back to the drawn cover', async () => {
    const [mine, other] = [await eventBySlug(shown), await eventBySlug(`cover-${run}`)]
    expect(mine?.cover).toEqual({
      src: `${process.env.SUPABASE_URL}/storage/v1/object/public/site/test/${shown}.webp`,
      small: `${process.env.SUPABASE_URL}/storage/v1/object/public/site/test/${shown}-small.webp`,
      width: 800,
      height: 450,
      alt: shown,
    })
    expect(other?.cover.src).toBe('/art/covers/talk-color.svg')
    expect((await clubYear(year))?.members[0]?.photo?.src).toContain(shown)
  })

  test('the schedule is in order', async () => {
    const event = await eventBySlug(shown)
    expect(event?.schedule.map(({ title }) => title)).toEqual([1, 2, 3].map((n) => shown + n))
  })

  test('pictures in a text take one extra query, and only site pictures that exist show', async () => {
    const asked = vi.spyOn(globalThis, 'fetch')
    const post = await postBySlug('guide', shown)
    expect(asked).toHaveBeenCalledTimes(2)
    expect(post?.blocks).toEqual([
      {
        id: 1,
        type: 'image',
        mediaId: expect.any(Number),
        caption: shown,
        picture: expect.objectContaining({ alt: shown, width: 800 }),
      },
    ])
  })

  test('an album shows and counts only photos that are ready and not deleted', async () => {
    const ready = [`gallery-${run}`, shown]
    expect((await albumBySlug(shown))?.photos.map(({ alt }) => alt)).toEqual(ready)
    const inList = (await publishedAlbums()).find(({ slug }) => slug === shown)
    expect(inList).toMatchObject({ photoCount: 2, cover: { alt: ready[0] } })
  })

  test('a very long address gives nothing', async () => {
    expect(await openEverywhere('a'.repeat(20_000))).toEqual(Array(6).fill(null))
  })

  test('strange search words are only words', async () => {
    for (const typed of [
      `'; drop table posts; --`,
      '"',
      '-"a b"',
      ':*',
      '\u0000\u0000',
      '😀'.repeat(60),
    ])
      expect(await searchSite(typed)).toBeInstanceOf(Array)
    expect(await searchSite('a')).toEqual([])
  })

  test('a database problem is an error, never an empty page', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      Response.json({ code: 'XX000', message: 'broken' }, { status: 500 }),
    )
    for (const read of [
      publishedEvents(),
      eventBySlug(shown),
      publishedPosts('guide'),
      postBySlug('guide', shown),
      clubYears(),
      clubYear(year),
      publishedAlbums(),
      albumBySlug(shown),
      currentNotices(),
      searchSite(word),
      everyRead(),
    ])
      await expect(read).rejects.toThrow('broken')
  })
})
