import { updateTag } from 'next/cache'
import { afterAll, beforeEach, expect, test, vi } from 'vitest'
import { restorePost, trashPost, unpublishPost } from '@/features/posts/actions'
import { postBySlug } from '@/features/posts/queries'
import { postToEdit, staffPosts } from '@/features/posts/staff-queries'
import { redirects } from '@/features/site/queries'
import { requireRight, type Role, type Staff } from '@/lib/auth/staff'
import { sessionDb } from '@/lib/db/session'
import { publicDb } from '@/lib/db/public'
import {
  become,
  elsewhere,
  logIn,
  logInWithApp,
  makePerson,
  removePeople,
  sql,
  tag,
  type Person,
} from '../support/people'
import { removePosts } from '../support/posts'
import { browser } from '../support/request'
import { savePost } from '../support/save-post'

const run = tag()
let count = 0
const newSlug = () => `made-up-${++count}-${run}`

beforeEach(() => {
  browser.cookies.clear()
  vi.mocked(updateTag).mockClear()
})
afterAll(() => {
  removePosts(run)
  sql(`delete from public.media where alt like '%-${run}'`)
  removePeople()
})

const text = [{ id: 1, type: 'text', text: [{ text: 'Open the terminal.' }] }]
const post = (more: object = {}) => ({
  id: null,
  version: 0,
  kind: 'guide' as const,
  title: 'Your first command',
  summary: 'Open a terminal and use it.',
  slug: newSlug(),
  theme: 'code',
  level: 'beginner' as const,
  coverKey: 'ctf-color' as const,
  coverId: '',
  blocks: JSON.stringify(text),
  then: 'save' as const,
  opened: 'draft' as const,
  ...more,
})
type Input = Parameters<typeof savePost>[0]
async function save(input: Partial<Input> = {}) {
  const answer = await savePost(post(input) as Input)
  if (!answer.ok) throw new Error(`${answer.message} ${JSON.stringify(answer.fields)}`)
  const { id, version, state, words } = answer.data
  const { slug } = words
  return { id, slug, version, input: { ...post(input), id, slug, version, opened: state } as Input }
}
const row = (id: number) =>
  sql(`select state, published_at is not null, deleted_at is not null from public.posts
    where id = ${id}`)
const cleared = () =>
  vi
    .mocked(updateTag)
    .mock.calls.map(([name]) => name)
    .sort()

/** Each role in its own browser. An admin has passed the second step. */
async function browserOf(role: Role) {
  const person = await makePerson(role)
  const { answer: staff, there } = await elsewhere(async () => {
    await (role === 'admin' ? logInWithApp(person) : logIn(person))
    return requireRight('write')
  })
  return { person, staff, enter: () => become(there) }
}

test('only writers and admins write, whatever is called', async () => {
  const callers: [Person | null, string][] = [
    [null, 'login'],
    [await makePerson(null), 'not_allowed'],
    [await makePerson('writer', 'disabled'), 'not_allowed'],
    [await makePerson('maintainer'), 'not_allowed'],
    [await makePerson('admin'), 'second_step'],
  ]
  for (const [person, problem] of callers) {
    browser.cookies.clear()
    if (person) await (problem === 'second_step' ? logIn : logInWithApp)(person)
    for (const answer of [
      await savePost(post()),
      await trashPost({ id: 1 }),
      await restorePost({ id: 1 }),
      await unpublishPost({ id: 1 }),
    ]) {
      expect(answer, String(person?.email)).toMatchObject({ ok: false, problem })
    }
  }
})

test('a writer saves a draft and sends it, but never publishes', async () => {
  const writer = await makePerson('writer')
  await logIn(writer)
  const { id, version, input } = await save()
  expect(row(id)).toBe('draft|f|f')
  expect(sql(`select author_name, author from public.posts where id = ${id}`)).toBe(
    `Test Person|${writer.id}`,
  )
  expect(cleared()).toEqual([])

  expect(await savePost({ ...input, then: 'publish' })).toMatchObject({ problem: 'not_allowed' })
  const sent = await savePost({ ...input, then: 'review' })
  expect(sent).toEqual({ ok: true, data: expect.objectContaining({ id, state: 'in_review' }) })
  expect(await unpublishPost({ id })).toMatchObject({ problem: 'not_allowed' })

  // The same without our code: the database says no by itself.
  const db = await sessionDb()
  const direct = await db.from('posts').update({ state: 'published' }).eq('id', id)
  expect(direct.error?.code).toBe('42501')
  expect(row(id)).toBe('in_review|f|f')
  const kept = await savePost({ ...input, version: version + 1, title: 'Better words' })
  expect(kept).toMatchObject({ ok: true, data: { state: 'in_review' } })
  expect((await publicDb.from('posts').select('id').eq('id', id)).data).toEqual([])
})

test('a writer sees and changes only their own', async () => {
  const [one, other] = [await browserOf('writer'), await browserOf('writer')]
  one.enter()
  const { id, input } = await save()
  const ids = async (staff: Staff) =>
    (await staffPosts({ staff, kind: 'guide' })).rows.map((row) => row.id)
  expect(await ids(one.staff)).toEqual([id])
  other.enter()
  expect(await ids(other.staff)).toEqual([])
  expect(await postToEdit(other.staff, 'guide', id)).toBeNull()
  expect(await savePost({ ...input, title: 'Mine now' })).toMatchObject({ problem: 'not_allowed' })
  expect(await trashPost({ id })).toMatchObject({ problem: 'not_allowed' })
  const db = await sessionDb()
  expect((await db.from('posts').update({ title: 'Mine' }).eq('id', id).select('id')).data).toEqual(
    [],
  )
  expect(sql(`select title from public.posts where id = ${id}`)).toBe('Your first command')
})

test('a guide cannot be saved as an article', async () => {
  const admin = await browserOf('admin')
  admin.enter()
  const { id, input } = await save()
  const article = { ...input, kind: 'article' as const, theme: 'story', title: 'Another kind' }
  expect(await savePost(article)).toMatchObject({ problem: 'not_allowed' })
  expect(sql(`select kind, title from public.posts where id = ${id}`)).toBe(
    'guide|Your first command',
  )
})

test('a half-written draft can be saved, but not sent or published', async () => {
  const admin = await browserOf('admin')
  admin.enter()
  const { id, input } = await save({ summary: '', blocks: '[]' })
  for (const then of ['review', 'publish'] as const) {
    expect(await savePost({ ...input, then })).toMatchObject({
      problem: 'invalid',
      fields: { summary: expect.any(String), blocks: expect.any(String) },
    })
  }
  const gone = JSON.stringify([...text, { type: 'image', mediaId: 999_999_999, caption: '' }])
  expect(
    await savePost({ ...input, summary: 'Good', blocks: gone, then: 'publish' }),
  ).toMatchObject({ fields: { 'blocks.1.mediaId': expect.stringContaining('deleted') } })
  expect(row(id)).toBe('draft|f|f')
  expect(await savePost({ ...input, blocks: gone })).toMatchObject({ ok: true })
})

test('what is typed is checked again, and an album photo is never a cover', async () => {
  const admin = await browserOf('admin')
  admin.enter()
  const photo = Number(
    sql(`insert into public.media (bucket, alt, owner, state, width, height)
      values ('gallery', 'Photo -${run}', '${admin.person.id}', 'ready', 9, 9) returning id`),
  )
  const wrong: [object, string][] = [
    [{ title: ' ' }, 'title'],
    [{ title: '\u200b\u3164\u2060' }, 'title'],
    [{ title: 'x'.repeat(161) }, 'title'],
    [{ summary: 'x'.repeat(301) }, 'summary'],
    [{ slug: '' }, 'slug'],
    [{ slug: 'Big Letters' }, 'slug'],
    [{ slug: '../admin' }, 'slug'],
    [{ theme: 'made-up' }, 'theme'],
    [{ level: 'expert' }, 'level'],
    [{ coverKey: '../../x' }, 'coverKey'],
    [{ coverId: String(photo) }, 'coverId'],
    [{ blocks: '[{"type":"html","html":"<script>"}]' }, 'blocks.0.type'],
    [{ blocks: 'nothing' }, 'blocks'],
  ]
  for (const [more, field] of wrong) {
    const answer = await savePost(post(more) as Input)
    expect(answer, JSON.stringify(more)).toMatchObject({
      problem: 'invalid',
      fields: { [field]: expect.any(String) },
    })
  }
  expect(await savePost({ ...post(), author: admin.person.id } as Input)).toMatchObject({
    problem: 'invalid',
  })
})

test('publishing shows it on the site, with exactly the right names in the cache', async () => {
  const [admin, writer] = [await browserOf('admin'), await browserOf('writer')]
  writer.enter()
  const { id, slug, input } = await save({ then: 'review' })
  admin.enter()
  expect(await postToEdit(admin.staff, 'guide', id)).toMatchObject({
    words: { title: input.title },
    state: 'in_review',
  })
  const { version } = (await postToEdit(admin.staff, 'guide', id))!
  const published = await savePost({ ...input, version, then: 'publish' })
  expect(published).toMatchObject({ ok: true, data: { state: 'published' } })
  expect(cleared()).toEqual([`post:guide:${slug}`, 'posts:guide'])
  expect(await postBySlug('guide', slug)).toMatchObject({
    title: input.title,
    author: 'Test Person',
    readingMinutes: 1,
  })

  // Now it belongs to the site, so its writer only reads it.
  writer.enter()
  const theirs = await postToEdit(writer.staff, 'guide', id)
  expect(theirs).toMatchObject({ state: 'published' })
  const late = { ...input, version: theirs!.version, title: 'Late idea' }
  expect(await savePost(late)).toMatchObject({ problem: 'not_allowed' })
  expect(await trashPost({ id })).toMatchObject({ problem: 'not_allowed' })
})

test('two people save at once: the second one gets the other words, and can then save', async () => {
  const [admin, writer] = [await browserOf('admin'), await browserOf('writer')]
  writer.enter()
  const { id, version, input } = await save()
  admin.enter()
  expect(await savePost({ ...input, title: 'From the admin' })).toMatchObject({ ok: true })
  writer.enter()
  const mine = { ...input, title: 'From the writer' }
  expect(await savePost(mine)).toMatchObject({
    ok: true,
    data: { saved: false, version: version + 1, words: { title: 'From the admin' } },
  })
  expect(sql(`select title from public.posts where id = ${id}`)).toBe('From the admin')
  expect(await savePost({ ...mine, version: version + 1 })).toMatchObject({ data: { saved: true } })
  expect(sql(`select title from public.posts where id = ${id}`)).toBe('From the writer')
  await trashPost({ id })
  expect(await savePost({ ...mine, version: version + 3 })).toMatchObject({
    problem: 'refused',
    message: expect.stringContaining('trash'),
  })
})

test('a published post that moves keeps its old address, a draft leaves none', async () => {
  const admin = await browserOf('admin')
  admin.enter()
  const draft = await save()
  const moved = await savePost({ ...draft.input, slug: newSlug() })
  expect(moved.ok).toBe(true)
  const { slug: old, input } = await save({ kind: 'article', theme: 'story', then: 'publish' })
  vi.mocked(updateTag).mockClear()
  const slug = newSlug()
  expect(await savePost({ ...input, slug })).toMatchObject({ ok: true, data: { words: { slug } } })
  expect(cleared()).toEqual([
    `post:article:${old}`,
    `post:article:${slug}`,
    'posts:article',
    'redirects',
  ])
  const mine = (await redirects()).filter(({ from }) => from.endsWith(run))
  expect(mine).toEqual([{ from: `/blog/${old}`, to: `/blog/${slug}` }])
})

const versionOf = (id: number) => Number(sql(`select version from public.posts where id = ${id}`))

test('an address that changed off the site leads to the new one only when it is published again', async () => {
  const [writer, admin] = [await browserOf('writer'), await browserOf('admin')]
  writer.enter()
  const { id, slug: old, input } = await save()
  admin.enter()
  const published = { ...input, version: versionOf(id), then: 'publish' as const }
  expect(await savePost(published)).toMatchObject({ data: { saved: true } })
  await unpublishPost({ id })
  const leads = async () => (await redirects()).filter(({ from }) => from === `/guides/${old}`)

  writer.enter()
  vi.mocked(updateTag).mockClear()
  const slug = newSlug()
  const moved = { ...input, opened: 'draft' as const, slug, then: 'save' as const }
  expect(await savePost({ ...moved, version: versionOf(id) })).toMatchObject({
    data: { saved: true },
  })
  expect(await leads()).toEqual([])

  admin.enter()
  vi.mocked(updateTag).mockClear()
  const again = { ...moved, version: versionOf(id), then: 'publish' as const }
  expect(await savePost(again)).toMatchObject({ data: { saved: true } })
  expect(cleared()).toContain('redirects')
  expect(await leads()).toEqual([{ from: `/guides/${old}`, to: `/guides/${slug}` }])
})

test('an address is used once, and the field says so', async () => {
  await logIn(await makePerson('writer'))
  const { slug } = await save()
  expect(await savePost(post({ slug, title: 'Another one' }))).toMatchObject({
    problem: 'invalid',
    fields: { slug: expect.stringContaining('already') },
  })
  await save({ kind: 'article', theme: 'story', slug })
})

test('a text that the database has no room for is refused with the reason', async () => {
  await logIn(await makePerson('writer'))
  const many = (count: number, one: object) => JSON.stringify(Array(count).fill(one))
  const code = (size: number, sign = 'x') => ({ type: 'code', title: '', code: sign.repeat(size) })
  const spans = Array.from({ length: 200 }, (_, n) => ({ text: 'a', ...(n % 2 && { bold: true }) }))
  const tooLong = {
    'much code': many(26, code(20_000)),
    'letters of three bytes': many(9, code(20_000, 'क')),
    'thousands of tiny marks': many(300, { type: 'text', text: spans }),
  }
  for (const [name, blocks] of Object.entries(tooLong)) {
    expect(await savePost(post({ blocks })), name).toMatchObject({
      problem: 'invalid',
      fields: { blocks: 'This is too long. Split it in two.' },
    })
  }
  for (const blocks of [
    many(24, code(20_000)),
    many(8, code(20_000, 'क')),
    many(60, { type: 'text', text: spans }),
  ]) {
    expect(await savePost(post({ blocks }))).toMatchObject({ ok: true })
  }
})

test('signs that the database cannot store are left out', async () => {
  await logIn(await makePerson('writer'))
  const blocks = '[{"type":"heading","text":"Yak\\u0000 \\ud83d\\udc02 \\ud83d!"}]'
  const { id } = await save({ blocks, title: 'Yak\u0000', summary: '\ud83d Moo' })
  expect(sql(`select title, summary from public.posts where id = ${id}`)).toBe('Yak|Moo')
  expect(sql(`select blocks -> 0 ->> 'text' from public.posts where id = ${id}`)).toBe('Yak 🐂 !')
})

test('when the answer got lost, the same words can be sent again', async () => {
  const [admin, other] = [await browserOf('admin'), await browserOf('writer')]
  admin.enter()
  const all = [
    { type: 'heading', text: ' Every kind ' },
    { type: 'text', text: [{ text: 'Bold', bold: true, link: '/events' }, { text: ' and not' }] },
    { type: 'list', ordered: true, items: [[{ text: 'One', code: true }]] },
    { type: 'code', title: 'Terminal', code: 'ls  -la' },
    { type: 'quote', text: 'Good', name: 'Somebody', about: '' },
    { type: 'note', tone: 'info', title: 'Hint', text: 'Save often.' },
    { type: 'question', question: 'Why?', answer: 'Because.' },
  ]
  const sent = post({
    title: ' Lost and found ',
    blocks: JSON.stringify(all.map((one, index) => ({ ...one, id: index + 1 }))),
  }) as Input
  const count = () => sql(`select count(*) from public.posts where slug = '${sent.slug}'`)
  const first = await savePost(sent)
  const again = await savePost(sent)
  expect(again).toMatchObject({ ok: true, data: { saved: true, id: first.ok && first.data.id } })
  expect(count()).toBe('1')
  const id = first.ok ? first.data.id : 0

  // The answer to the first press was lost, and the next press is another button.
  const live = { ok: true, data: { id, saved: true, state: 'published' } }
  expect(await savePost({ ...sent, then: 'publish' })).toMatchObject(live)
  const day = sql(`select published_at from public.posts where id = ${id}`)
  expect(await savePost(sent)).toMatchObject(live)
  expect(sql(`select published_at from public.posts where id = ${id}`)).toBe(day)

  // The same for a saved one, whose version went on without the page.
  const next = { ...sent, id, version: again.ok ? again.data.version : 0 }
  expect(await savePost({ ...next, title: 'Other' })).toMatchObject({ data: { saved: false } })
  expect(await savePost(next)).toMatchObject(live)

  const taken = { problem: 'invalid', fields: { slug: expect.stringContaining('already') } }
  expect(await savePost({ ...sent, title: 'Other words' })).toMatchObject(taken)
  other.enter()
  expect(await savePost(sent)).toMatchObject(taken)
  admin.enter()
  await trashPost({ id })
  expect(await savePost(sent)).toMatchObject(taken)
  expect(count()).toBe('1')
})

test('unpublish, trash and restore: it leaves the site at once and comes back as a draft', async () => {
  const admin = await browserOf('admin')
  admin.enter()
  const { id, slug } = await save({ then: 'publish' })
  const day = sql(`select published_at from public.posts where id = ${id}`)
  vi.mocked(updateTag).mockClear()
  expect(await unpublishPost({ id })).toMatchObject({ ok: true })
  expect(row(id)).toBe('draft|t|f')
  expect(cleared()).toEqual([`post:guide:${slug}`, 'posts:guide'])
  const { version } = (await postToEdit(admin.staff, 'guide', id))!
  await savePost({ ...post({ slug }), id, version, then: 'publish' })
  expect(sql(`select published_at from public.posts where id = ${id}`)).toBe(day)

  vi.mocked(updateTag).mockClear()
  expect(await trashPost({ id })).toMatchObject({ ok: true })
  expect(cleared()).toEqual([`post:guide:${slug}`, 'posts:guide'])
  expect(await postBySlug('guide', slug)).toBeNull()
  expect(await postToEdit(admin.staff, 'guide', id)).toBeNull()
  const trash = await staffPosts({ staff: admin.staff, kind: 'guide', show: 'trash' })
  expect(trash.rows.map((row) => row.id)).toContain(id)

  vi.mocked(updateTag).mockClear()
  expect(await restorePost({ id })).toMatchObject({ ok: true })
  expect(row(id)).toBe('draft|t|f')
  expect(cleared()).toEqual([])
  expect(await trashPost({ id: 999_999_999 })).toMatchObject({ problem: 'not_allowed' })
})

test('the list goes on where it stopped, and filters by state', async () => {
  const { person, staff, enter } = await browserOf('writer')
  sql(`insert into public.posts (kind, slug, title, author, state, updated_at)
    select 'guide', 'many-' || n || '-${run}', 'Many ' || n, '${person.id}',
      case when n % 2 = 0 then 'draft' else 'in_review' end, now() - n / 2 * interval '1 minute'
    from generate_series(1, 45) n`)
  enter()
  const first = await staffPosts({ staff, kind: 'guide' })
  expect(first.rows).toHaveLength(30)
  const rest = await staffPosts({ staff, kind: 'guide', before: first.next! })
  expect(rest.next).toBeNull()
  expect(new Set([...first.rows, ...rest.rows].map(({ id }) => id)).size).toBe(45)
  const waiting = await staffPosts({ staff, kind: 'guide', show: 'review' })
  expect(new Set(waiting.rows.map(({ state }) => state))).toEqual(new Set(['in_review']))
  expect((await staffPosts({ staff, kind: 'article' })).rows).toEqual([])
  expect((await staffPosts({ staff, kind: 'guide', before: 'x),or(id.gt.0' })).rows).toHaveLength(
    30,
  )
})

test('a draft that saves itself adds no line to Activity for every pause', async () => {
  const lines = (id: number) =>
    sql(`select string_agg(action || coalesce(details ->> 'state', ''), ' ' order by id)
      from private.activity where table_name = 'posts' and row_id = '${id}'`)
  await logIn(await makePerson('writer'))
  const first = await save({ quiet: true })
  const { id } = first
  let { version, input } = first
  for (const title of ['One', 'Two', 'Three']) {
    ;({ version, input } = await save({ ...input, version, title, quiet: true }))
  }
  expect(lines(id)).toBe('insert')
  await save({ ...input, version, then: 'review', quiet: false })
  expect(lines(id)).toBe('insert updatein_review')

  // Somebody else is always a new line, and so is a field that the last line did not name.
  await logIn(await makePerson('lead_writer'))
  ;({ version, input } = await save({
    ...input,
    opened: 'in_review',
    quiet: false,
    version: version + 1,
    title: 'Four',
  }))
  ;({ version, input } = await save({ ...input, version, title: 'Five' }))
  expect(lines(id)).toBe('insert updatein_review update')
  ;({ version, input } = await save({ ...input, version, summary: 'Another one.' }))
  expect(lines(id)).toBe('insert updatein_review update update')
  ;({ version, input } = await save({ ...input, version, then: 'publish' }))
  await save({ ...input, version, title: 'Six' })
  expect(lines(id)).toBe('insert updatein_review update update updatepublished update')
})

test('nothing on the site and nothing in review is saved by itself', async () => {
  await logIn(await makePerson('lead_writer'))
  const sent = await save({ then: 'review' })
  expect(await savePost({ ...sent.input, title: 'By itself', quiet: true })).toMatchObject({
    ok: false,
    problem: 'not_allowed',
  })
  const live = await save({ then: 'publish' })
  const quiet = { ...live.input, title: 'By itself', then: 'save' as const, quiet: true }
  expect(await savePost(quiet)).toMatchObject({ ok: false, problem: 'not_allowed' })
  // Published while the page still shows a draft.
  expect(await savePost({ ...quiet, opened: 'draft' })).toMatchObject({
    ok: true,
    data: { saved: false, state: 'published' },
  })
  expect(await savePost({ ...quiet, opened: 'draft', then: 'publish' })).toMatchObject({
    ok: false,
  })
  expect(sql(`select title from public.posts where id = ${live.id}`)).toBe(live.input.title)
})

test('a new author is always a line in Activity, also right after the post was made', async () => {
  const [lead, other] = [await makePerson('lead_writer'), await makePerson('writer')]
  await logIn(lead)
  const { id } = await save()
  sql(`begin; select set_config('request.jwt.claims', '{"sub":"${lead.id}"}', true);
    update public.posts set author = '${other.id}' where id = ${id}; commit`)
  expect(
    sql(`select string_agg(action || coalesce(':' || array_to_string(fields, ','), ''), ' ' order by id)
      from private.activity where table_name = 'posts' and row_id = '${id}'`),
  ).toMatch(/^insert update:.*author/)
})

test('words of one person are never saved for another who logged in on the same page', async () => {
  const [first, second] = [await makePerson('writer'), await makePerson('writer')]
  await logIn(first)
  const { id, input } = await save()
  browser.cookies.clear()
  await logIn(second)
  for (const mine of [
    { ...input, writer: first.id },
    { ...post(), writer: first.id },
  ]) {
    expect(await savePost(mine as Input)).toMatchObject({
      problem: 'refused',
      message: expect.stringContaining('Another person is logged in'),
    })
  }
  expect(sql(`select count(*) from public.posts where author = '${second.id}'`)).toBe('0')
  expect(sql(`select version from public.posts where id = ${id}`)).toBe('1')
})
