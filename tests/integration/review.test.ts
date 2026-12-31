import { afterAll, beforeEach, expect, test } from 'vitest'
import { publishPost } from '@/features/posts/actions'
import { postBySlug } from '@/features/posts/queries'
import {
  addNote,
  answerNote,
  askForChanges,
  changeNote,
  removeNote,
} from '@/features/posts/review-actions'
import { notesOf, postsToReview, reviewCounts } from '@/features/posts/review-queries'
import { postToEdit } from '@/features/posts/staff-queries'
import { requireStaff, type Role } from '@/lib/auth/staff'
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

beforeEach(() => browser.cookies.clear())
afterAll(() => {
  removePosts(run)
  removePeople()
})

const blocks = [
  { id: 1, type: 'heading', text: 'Start' },
  { id: 2, type: 'text', text: [{ text: 'Seven teams.' }] },
]
const words = (more: object = {}) => ({
  id: null as number | null,
  version: 0,
  kind: 'article' as const,
  title: 'What we learned',
  summary: 'Three mistakes.',
  slug: `made-up-${++count}-${run}`,
  theme: 'story',
  level: 'all' as const,
  coverKey: 'story-color' as const,
  coverId: '',
  blocks: JSON.stringify(blocks),
  then: 'save' as const,
  opened: 'draft' as const,
  ...more,
})
type Input = Parameters<typeof savePost>[0]

async function browserOf(role: Role, from = 'club') {
  const person = await makePerson(role)
  if (from === 'community') {
    sql(`update public.staff_accounts set writer_from = '${from}' where user_id = '${person.id}'`)
  }
  const { answer: staff, there } = await elsewhere(async () => {
    await (role.includes('admin') ? logInWithApp(person) : logIn(person))
    return requireStaff({ right: ['write', 'publish'] })
  })
  return { person, staff, enter: () => become(there) }
}

/** The writer sends an article, and both know its version. */
async function sent(writer: Awaited<ReturnType<typeof browserOf>>) {
  writer.enter()
  const input = words({ then: 'review' })
  const answer = await savePost(input as Input)
  if (!answer.ok) throw new Error(answer.message)
  const { id, version, state } = answer.data
  return { id, version, input: { ...input, id, version, opened: state } as Input }
}
const field = (id: number, name: string) => sql(`select ${name} from public.posts where id = ${id}`)
const note = (post: { id: number; version: number }, more: object = {}) =>
  ({
    ...post,
    block: blocks[1],
    kind: 'fix',
    words: 'It was eleven.',
    better: '',
    ...more,
  }) as Parameters<typeof addNote>[0]
const only = ({ id, version }: { id: number; version: number }) => ({ id, version })

test('only people who may publish review, whatever is called', async () => {
  const callers: [Person | null, string][] = [
    [null, 'login'],
    [await makePerson('writer'), 'not_allowed'],
    [await makePerson('maintainer'), 'not_allowed'],
    [await makePerson('super_admin'), 'second_step'],
  ]
  const post = { id: 1, version: 1 }
  for (const [person, problem] of callers) {
    browser.cookies.clear()
    if (person) await (problem === 'second_step' ? logIn : logInWithApp)(person)
    for (const answer of [
      await addNote(note(post)),
      await changeNote({ id: 1, kind: 'fix', words: 'x', better: '' }),
      await removeNote({ id: 1 }),
      await askForChanges({ ...post, words: 'x' }),
      await publishPost({ ...post, openFixes: 0, pictures: {} }),
    ]) {
      expect(answer, String(person?.email)).toMatchObject({ ok: false, problem })
    }
  }
})

test('from the first note to the site: ask, answer, use the better words, send again, publish', async () => {
  const [writer, lead] = [await browserOf('writer'), await browserOf('lead_writer')]
  const post = await sent(writer)

  lead.enter()
  const better = 'Eleven teams.'
  expect(await addNote(note(only(post), { better }))).toEqual({ ok: true, data: undefined })
  await addNote(note(only(post), { kind: 'idea', words: 'A photo?', block: blocks[0] }))
  await addNote(note(only(post), { kind: 'great', words: 'Best line.', block: null }))
  const state = () => ({
    id: post.id,
    state: 'changes' as const,
    sentAt: field(post.id, 'sent_at'),
  })
  const { notes } = await notesOf(lead.staff, state())
  expect(notes).toMatchObject([
    { block: blocks[1], kind: 'fix', better, canChange: true, answer: null },
    { block: blocks[0], kind: 'idea' },
    { block: null, kind: 'great' },
  ])
  const [fix, idea] = notes
  expect(await changeNote({ id: fix!.id, kind: 'fix', words: 'Eleven!', better })).toMatchObject({
    ok: true,
  })
  expect(await askForChanges({ ...only(post), words: ' Lovely read. ' })).toMatchObject({
    ok: true,
  })
  expect(field(post.id, 'state')).toBe('changes')
  const late = { ok: false, problem: 'refused', message: expect.stringContaining('sent already') }
  expect(await removeNote({ id: fix!.id })).toMatchObject(late)

  writer.enter()
  const mine = await notesOf(writer.staff, state())
  expect(mine.asked).toMatchObject({ words: 'Lovely read.', reviewer_name: 'Test Person' })
  expect(mine.notes[0]).toMatchObject({ words: 'Eleven!', canChange: false })
  expect(await answerNote({ id: idea!.id, answer: 'kept' })).toMatchObject({ ok: true })
  const { version } = (await postToEdit(writer.staff, 'article', post.id))!
  const text = [blocks[0], { ...blocks[1], text: [{ text: better }] }]
  const again = await savePost({
    ...post.input,
    version,
    opened: 'changes',
    blocks: JSON.stringify(text),
    used: [fix!.id],
    then: 'review',
  })
  expect(again).toMatchObject({ ok: true, data: { saved: true, state: 'in_review' } })
  expect((await notesOf(writer.staff, state())).notes.map(({ answer }) => answer)).toEqual([
    'used',
    'kept',
    null,
  ])

  lead.enter()
  const listed = (await postsToReview('waiting', 0)).rows.find(({ id }) => id === post.id)
  expect(listed).toMatchObject({ isSecond: true, isCommunity: false, notes: { length: 3 } })
  const now = Number(field(post.id, 'version'))
  expect(
    await publishPost({ id: post.id, version: now, openFixes: 0, pictures: {} }),
  ).toMatchObject({ ok: true })
  expect(field(post.id, 'state')).toBe('published')
  expect(
    sql(`select kind from private.jobs where payload ->> 'post' = '${post.id}' or payload ->> 'review'
      in (select id::text from public.post_reviews where post_id = ${post.id}) order by id`),
  ).toBe('email.draft_notes\nemail.article_live')
})

test('what the reviewer read is what happens: a save in between stops everything', async () => {
  const [writer, lead] = [await browserOf('writer'), await browserOf('lead_writer')]
  const post = await sent(writer)
  expect(await savePost({ ...post.input, title: 'New words' })).toMatchObject({ ok: true })
  lead.enter()
  const changed = { ok: false, problem: 'changed' }
  expect(await addNote(note(only(post)))).toMatchObject(changed)
  expect(await askForChanges({ ...only(post), words: 'x' })).toMatchObject(changed)
  expect(await publishPost({ ...only(post), openFixes: 0, pictures: {} })).toMatchObject(changed)
  expect(field(post.id, 'state')).toBe('in_review')
})

test('an open "Fix this" that nobody mentioned stops publishing, in the editor too', async () => {
  const [writer, lead] = [await browserOf('writer'), await browserOf('lead_writer')]
  const post = await sent(writer)
  lead.enter()
  await addNote(note(only(post)))
  const stopped = { ok: false, problem: 'refused', message: expect.stringContaining('still open') }
  expect(await publishPost({ ...only(post), openFixes: 0, pictures: {} })).toMatchObject(stopped)
  expect(await savePost({ ...post.input, then: 'publish' })).toMatchObject(stopped)
  expect(await publishPost({ ...only(post), openFixes: 1, pictures: {} })).toMatchObject({
    ok: true,
  })
})

test('asking for nothing is refused with the reason, and a half-written article is not published', async () => {
  const [writer, lead] = [await browserOf('writer'), await browserOf('lead_writer')]
  const post = await sent(writer)
  sql(`update public.posts set summary = '' where id = ${post.id}`)
  const now = { id: post.id, version: post.version + 1 }
  lead.enter()
  expect(await askForChanges({ ...now, words: '' })).toMatchObject({
    message: expect.stringContaining('Leave a note'),
  })
  expect(await publishPost({ ...now, openFixes: 0, pictures: {} })).toMatchObject({
    message: expect.stringContaining('Something is missing'),
  })
  const gone = { id: 99, type: 'heading', text: 'Gone since' }
  expect(await addNote(note(now, { block: gone }))).toMatchObject({ ok: true })
  expect((await notesOf(lead.staff, now)).notes.at(-1)).toMatchObject({ block: gone })
  expect(await addNote(note(now, { words: ' ' }))).toMatchObject({ problem: 'invalid' })
})

test('a writer answers no note of somebody else, and a super admin publishes', async () => {
  const [writer, other] = [await browserOf('writer', 'community'), await browserOf('writer')]
  const boss = await browserOf('super_admin')
  const post = await sent(writer)
  boss.enter()
  const before = await reviewCounts()
  expect(before.waiting).toBeGreaterThan(0)
  expect((await postsToReview('all', 0)).rows.find(({ id }) => id === post.id)).toMatchObject({
    isCommunity: true,
    isSecond: false,
  })
  await addNote(note(only(post)))
  const id = Number(sql(`select id from public.post_notes where post_id = ${post.id}`))
  other.enter()
  expect(await answerNote({ id, answer: 'done' })).toMatchObject({ problem: 'not_allowed' })
  boss.enter()
  expect(await publishPost({ ...only(post), openFixes: 1, pictures: {} })).toMatchObject({
    ok: true,
  })
})

test('a save never changes what was published or sent back in the meantime', async () => {
  const [writer, lead] = [await browserOf('writer'), await browserOf('lead_writer')]
  const post = await sent(writer)
  const mine = { ...post.input, title: 'Half a sent' }
  /** The form sends old words again by itself with the newest version, so the version stops nothing. */
  const saveAgain = () => savePost({ ...mine, version: Number(field(post.id, 'version')) })
  const stopped = (state: string) => ({ ok: true, data: { saved: false, state } })

  lead.enter()
  await askForChanges({ ...only(post), words: 'Look again.' })
  writer.enter()
  expect(await saveAgain()).toMatchObject(stopped('changes'))
  expect(await savePost({ ...post.input, then: 'review', version: post.version })).toMatchObject(
    stopped('changes'),
  )

  lead.enter()
  const version = Number(field(post.id, 'version'))
  expect(await publishPost({ id: post.id, version, openFixes: 0, pictures: {} })).toMatchObject({
    ok: true,
  })
  expect(await saveAgain()).toMatchObject(stopped('published'))
  expect(await savePost({ ...mine, summary: '', version: version + 1 })).toMatchObject(
    stopped('published'),
  )
  expect(await savePost({ ...mine, then: 'publish', version: version + 1 })).toMatchObject(
    stopped('published'),
  )
  expect(field(post.id, 'title')).toBe('What we learned')
  writer.enter()
  expect(await saveAgain()).toMatchObject({ ok: false, problem: 'not_allowed' })

  // Whoever has seen the new state can go on.
  lead.enter()
  const now = { version: version + 1, opened: 'published' as const }
  expect(await savePost({ ...mine, ...now })).toMatchObject({ data: { saved: true } })
})

test('visitors read "community writer" only for a community writer, and it follows the account', async () => {
  const [guest, club, lead] = [
    await browserOf('writer', 'community'),
    await browserOf('writer'),
    await browserOf('lead_writer'),
  ]
  const [outside, inside] = [await sent(guest), await sent(club)]
  lead.enter()
  for (const post of [outside, inside]) {
    const { id, version } = only(post)
    expect(await publishPost({ id, version, openFixes: 0, pictures: {} })).toMatchObject({
      ok: true,
    })
  }
  const shown = async (post: typeof outside) =>
    (await postBySlug('article', post.input.slug))?.isByCommunity
  expect([await shown(outside), await shown(inside)]).toEqual([true, false])
  sql(`update public.staff_accounts set writer_from = 'club' where user_id = '${guest.person.id}'`)
  expect(await shown(outside)).toBe(false)
})

test('a new description of a picture stops publishing, although the post has no new version', async () => {
  const [writer, lead] = [await browserOf('writer'), await browserOf('lead_writer')]
  const alt = `Four people -${run}`
  const id = Number(
    sql(`insert into public.media (bucket, alt, hash, owner, state, width, height, bytes)
      values ('site', '${alt}', md5('${run}') || md5('${run}'), '${writer.person.id}', 'ready', 9, 9, 9) returning id`),
  )
  const post = await sent(writer)
  sql(`update public.posts set cover_id = ${id} where id = ${post.id}`)
  const read = { id: post.id, version: Number(field(post.id, 'version')), openFixes: 0 }
  sql(`update public.media set alt = 'Buy this -${run}' where id = ${id}`)
  lead.enter()
  const changed = { ok: false, problem: 'changed' }
  expect(await publishPost({ ...read, pictures: { [id]: alt } })).toMatchObject(changed)
  const now = { ...read, pictures: { [id]: `Buy this -${run}` } }
  expect(await publishPost(now)).toMatchObject({ ok: true })
  sql(`delete from public.posts where id = ${post.id}; delete from public.media where id = ${id}`)
})
