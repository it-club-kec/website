import { plainYak } from '@/components/art/yak-style'
import { updateTag } from 'next/cache'
import sharp from 'sharp'
import { afterAll, beforeEach, expect, test, vi } from 'vitest'
import { uploadPicture } from '@/features/media/actions'
import { peopleWithoutYear, personToEdit, staffTeam, staffYears } from '@/features/people/staff'
import {
  addYear,
  orderYear,
  removeYear,
  savePerson,
  savePhoto,
  showYear,
  takeDown,
} from '@/features/people/staff-actions'
import { GET } from '@/app/api/people/photo/[file]/route'
import { tags } from '@/lib/cache'
import { publicDb } from '@/lib/db/public'
import { sessionDb } from '@/lib/db/session'
import { handlers } from '@/lib/jobs/handlers'
import { removePictures } from '../support/media'
import { logIn, logInWithApp, makePerson, removePeople, sql, type Person } from '../support/people'
import { filesOf } from '../support/media'
import { asFile, bomb, phonePhoto, pixels } from '../support/pictures'
import { browser } from '../support/request'
import { tag } from '../support/sql'
import { madeUpTeam } from '../support/team'

const team = madeUpTeam()

beforeEach(() => {
  browser.cookies.clear()
  vi.mocked(updateTag).mockClear()
})
afterAll(async () => {
  team.remove()
  await removePictures(team.run)
  removePeople()
})

const words = (name: string, more = {}) => ({
  id: null as number | null,
  version: 0,
  requestId: crypto.randomUUID() as string,
  name: team.name(name),
  ...plainYak,
  photoId: '',
  quote: '',
  github: '',
  linkedin: '',
  email: '',
  places: [] as { year: string; title: string; group: string }[],
  ...more,
})
const place = (year: number) => ({ year: String(year), title: team.title, group: 'Test group' })
const done = <T>(answer: { ok: true; data: T } | { ok: false; message: string }) => {
  if (!answer.ok) throw new Error(JSON.stringify(answer))
  return answer.data
}
async function makeYear(from = '') {
  const { slug } = done(await addYear({ year: team.year(), from }))
  return (await staffYears()).find((year) => year.slug === slug)!
}
const now = async (slug: string) => (await staffYears()).find((year) => year.slug === slug)!
const seenByVisitors = async (slug: string) =>
  (
    await publicDb
      .from('club_years')
      .select('members:year_members(person:people(name))')
      .eq('slug', slug)
      .maybeSingle()
  ).data?.members.map(({ person }) => person.name)

test('nobody but an admin past the second step changes the team', async () => {
  await logInWithApp(await makePerson('admin'))
  const year = await makeYear()
  const { id } = done(await savePerson(words('Safe', { places: [place(year.id)] })))
  // Only rows of this test, because others add people at the same time.
  const rows = () =>
    sql(`select (select to_jsonb(p) from public.people p where id = ${id}),
      (select to_jsonb(y) from public.club_years y where id = ${year.id}),
      (select count(*) from public.people where name = '${team.name('Stranger')}'),
      (select count(*) from public.club_years where slug = '19-20')`)
  const before = rows()
  const callers: [Person | null, string][] = [
    [null, 'login'],
    [await makePerson('admin', 'disabled'), 'not_allowed'],
    [await makePerson('writer'), 'not_allowed'],
    [await makePerson('maintainer'), 'not_allowed'],
    [await makePerson('admin'), 'second_step'],
  ]
  for (const [caller, problem] of callers) {
    browser.cookies.clear()
    if (caller) await (problem === 'second_step' ? logIn : logInWithApp)(caller)
    for (const answer of [
      await savePerson(words('Stranger')),
      await takeDown({ id, what: 'person' }),
      await addYear({ year: '19/20', from: '' }),
      await showYear({ id: year.id, version: year.version, show: true }),
      await removeYear({ id: year.id }),
      await orderYear({ id: year.id, version: year.version, members: [] }),
    ]) {
      expect(answer).toMatchObject({ ok: false, problem })
    }
  }
  expect(rows()).toBe(before)
})

test('a year goes from an empty draft to the site and into the next year', async () => {
  await logInWithApp(await makePerson('admin'))
  const year = await makeYear()
  expect(await showYear({ id: year.id, version: year.version, show: true })).toMatchObject({
    message: 'Add at least one person first.',
  })
  for (const name of ['One', 'Two', 'Three']) {
    done(await savePerson(words(name, { places: [place(year.id)] })))
  }
  expect(await seenByVisitors(year.slug)).toBeUndefined()
  done(await showYear({ id: year.id, version: year.version, show: true }))
  expect(updateTag).toHaveBeenCalledWith(tags.people())
  expect(await seenByVisitors(year.slug)).toHaveLength(3)

  const open = await now(year.slug)
  const order = (await staffTeam(year.id)).map(({ id }) => id).reverse()
  done(await orderYear({ id: year.id, version: open.version, members: order }))
  expect((await staffTeam(year.id)).map(({ id }) => id)).toEqual(order)
  expect(await orderYear({ id: year.id, version: open.version, members: order })).toMatchObject({
    problem: 'changed',
  })

  const copy = await makeYear(String(year.id))
  expect(copy).toMatchObject({ isLive: false, people: 3 })
  expect((await staffTeam(copy.id)).map(({ name }) => name)).toEqual(
    (await staffTeam(year.id)).map(({ name }) => name),
  )
  expect(await seenByVisitors(copy.slug)).toBeUndefined()
  expect(await addYear({ year: copy.slug, from: '' })).toMatchObject({
    fields: { year: 'This year is there already.' },
  })

  expect(await removeYear({ id: year.id })).toMatchObject({ problem: 'refused' })
  done(await removeYear({ id: copy.id }))
  expect(await staffTeam(year.id)).toHaveLength(3)
  done(await showYear({ id: year.id, version: (await now(year.slug)).version, show: false }))
  expect(await seenByVisitors(year.slug)).toBeUndefined()
})

test.each(['27/29', '2027/28', '27', '28/27'])('%s is not a club year', async (year) => {
  await logInWithApp(await makePerson('admin'))
  expect(await addYear({ year, from: '' })).toMatchObject({ problem: 'invalid' })
})

test('two people edit one person: the second gets both versions', async () => {
  await logInWithApp(await makePerson('admin'))
  const year = await makeYear()
  const mine = words('Both', { places: [place(year.id)] })
  const { id, version } = done(await savePerson(mine))
  done(await savePerson({ ...mine, id, version, quote: 'Theirs', github: '@made-up' }))
  const late = done(await savePerson({ ...mine, id, version, quote: 'Mine', places: [] }))
  expect(late).toMatchObject({
    saved: false,
    current: {
      quote: 'Theirs',
      github: 'https://github.com/made-up',
      places: [{ year: String(year.id), title: team.title, group: 'Test group' }],
    },
  })
  const last = done(
    await savePerson({ ...mine, id, version: late.version, quote: 'Mine', places: [] }),
  )
  expect(last).toMatchObject({ saved: true, current: { quote: 'Mine', places: [] } })
  expect((await peopleWithoutYear()).map(({ personId }) => personId)).toContain(id)
})

test('a form that is still open does not take the person out of a new year', async () => {
  const boss = await makePerson('admin')
  await logInWithApp(boss)
  const year = await makeYear()
  const mine = words('Open form', { places: [place(year.id)] })
  const { id, version } = done(await savePerson(mine))
  const lines = () =>
    sql(
      `select count(*) from private.activity where actor = '${boss.id}' and table_name = 'people'`,
    )
  const before = lines()
  const next = await makeYear(String(year.id))
  expect(lines()).toBe(before)
  expect(done(await savePerson({ ...mine, id, version, quote: 'New' }))).toMatchObject({
    saved: false,
    current: {
      places: expect.arrayContaining([expect.objectContaining({ year: String(next.id) })]),
    },
  })
  expect(await staffTeam(next.id)).toHaveLength(1)
})

test('a new person sent again after a lost answer is made once', async () => {
  await logInWithApp(await makePerson('admin'))
  const mine = words('Once')
  const first = done(await savePerson(mine))
  const again = done(await savePerson({ ...mine, quote: 'Better' }))
  expect(again).toMatchObject({ id: first.id, saved: true, current: { quote: 'Better' } })
  expect(done(await savePerson(mine))).toMatchObject({ id: first.id, saved: false })
  expect(sql(`select count(*) from public.people where name = '${mine.name}'`)).toBe('1')
})

test('every mistake is told at its field', async () => {
  await logInWithApp(await makePerson('admin'))
  const year = await makeYear()
  const answer = await savePerson({
    ...words('Wrong'),
    name: ' ',
    github: 'https://evil.example/x',
    linkedin: 'javascript:alert(1)',
    email: 'nobody',
    places: [place(year.id), { ...place(year.id), title: '' }],
  })
  expect(answer).toMatchObject({ ok: false, problem: 'invalid' })
  expect(Object.keys((!answer.ok && answer.fields) || {}).toSorted()).toEqual([
    'email',
    'github',
    'linkedin',
    'name',
    'places.1.title',
    'places.1.year',
  ])
})

test('a photo comes down with its file, and a person with everything', async () => {
  await logInWithApp(await makePerson('admin'))
  const year = await makeYear()
  const color = `#${tag().slice(0, 6)}`
  const file = asFile(await pixels(300, 300, color).jpeg().toBuffer())
  const photo = done(await uploadPicture({ file, alt: `Test photo -${team.run}` }))
  const mine = words('Photo', { places: [place(year.id)], photoId: String(photo.id) })
  const { id, version } = done(await savePerson(mine))
  // A photo from Media, from before people had one of their own.
  expect((await staffTeam(year.id))[0]?.photo).toEqual({ src: photo.small })
  expect((await fetch(photo.src)).ok).toBe(true)

  done(await takeDown({ id, what: 'photo' }))
  expect(updateTag).toHaveBeenCalledWith(tags.people())
  expect(updateTag).toHaveBeenCalledWith(tags.media())
  const job = sql(
    `select payload from private.jobs where idempotency_key = 'files.delete/media/${photo.id}'`,
  )
  await handlers['files.delete']?.(JSON.parse(job), false)
  expect((await fetch(photo.src)).ok).toBe(false)
  expect((await personToEdit(await sessionDb(), id))?.words).toMatchObject({
    photoId: '',
    name: mine.name,
  })
  expect(done(await savePerson({ ...mine, id, version }))).toMatchObject({
    saved: false,
    current: { photoId: '' },
  })

  done(await takeDown({ id, what: 'person' }))
  expect(await staffTeam(year.id)).toHaveLength(0)
  expect(await savePerson({ ...mine, id, version })).toMatchObject({ problem: 'refused' })
})

const plain = async (color = `#${tag().slice(0, 6)}`) =>
  asFile(await pixels(640, 640, color).jpeg().toBuffer())
const ask = (src: string) => {
  const file = src.split('/').at(-1) ?? ''
  return GET(new Request(`http://localhost${src}`), { params: Promise.resolve({ file }) })
}
const photoOf = async (id: number) => (await personToEdit(await sessionDb(), id))!.photo!.src
const nobody = () => browser.cookies.clear()

test('a real photo is there for visitors only while the person is, and all files go with it', async () => {
  const boss = await makePerson('admin')
  await logInWithApp(boss)
  const year = await makeYear()
  const { id } = done(await savePerson(words('Real', { places: [place(year.id)] })))
  const photo = asFile(await phonePhoto(`#${tag().slice(0, 6)}`))
  done(await savePhoto({ id, photo }))
  expect(updateTag).toHaveBeenCalledWith(tags.people())
  const first = await photoOf(id)

  // The year is a draft: only staff.
  const staff = await ask(first)
  expect([staff.status, staff.headers.get('cache-control')]).toEqual([200, 'private, no-store'])
  nobody()
  expect((await ask(first)).status).toBe(404)
  const file = first.split('/').at(-1)!
  expect(
    (await fetch(`${process.env.SUPABASE_URL}/storage/v1/object/public/people/${file}`)).ok,
  ).toBe(false)

  await logInWithApp(boss)
  done(await showYear({ id: year.id, version: (await now(year.slug)).version, show: true }))
  nobody()
  const answer = await ask(first)
  expect(answer.headers.get('cache-control')).toBe('public, max-age=3600, s-maxage=300')
  const drawn = await sharp(Buffer.from(await answer.arrayBuffer())).metadata()
  expect(drawn).toMatchObject({ format: 'webp', width: 640, height: 640, hasAlpha: false })
  expect([drawn.exif, drawn.xmp]).toEqual([undefined, undefined])

  // Another photo: the files of the first one are nobody's now.
  await logInWithApp(boss)
  done(await savePhoto({ id, photo: await plain() }))
  const second = await photoOf(id)
  expect((await ask(first)).status).toBe(404)
  const drop = async (src: string) => {
    const key = `files.delete/people/${src.split('/').at(-1)!.replace('.webp', '')}`
    const job = sql(
      `select payload from private.jobs where idempotency_key = '${key}' and run_at <= now()`,
    )
    await handlers['files.delete']?.(JSON.parse(job), false)
  }
  await drop(first)
  expect((await filesOf('people').download(first.split('/').at(-1)!)).data).toBeNull()

  done(await takeDown({ id, what: 'photo' }))
  expect((await personToEdit(await sessionDb(), id))?.photo).toBeNull()
  expect((await ask(second)).status).toBe(404)
  await drop(second)
  expect((await filesOf('people').download(second.split('/').at(-1)!)).data).toBeNull()
})

test('a photo that is no photo is refused, and so is everybody without the right', async () => {
  const boss = await makePerson('admin')
  await logInWithApp(boss)
  const { id } = done(await savePerson(words('Refused')))
  for (const photo of [asFile('<svg xmlns="http://www.w3.org/2000/svg"/>'), asFile(bomb())]) {
    expect(await savePhoto({ id, photo })).toMatchObject({ problem: 'invalid' })
  }
  expect(await savePhoto({ id: 999_999_999, photo: await plain() })).toMatchObject({
    problem: 'refused',
  })
  await logIn(await makePerson('writer'))
  expect(await savePhoto({ id, photo: await plain() })).toMatchObject({
    problem: 'not_allowed',
  })
  expect(sql(`select count(*) from public.person_photos where person_id = ${id}`)).toBe('0')
})

test('a photo without a background stays see-through', async () => {
  await logInWithApp(await makePerson('admin'))
  const { id } = done(await savePerson(words('See-through')))
  const half = await sharp({
    create: { width: 640, height: 640, channels: 4, background: '#0000' },
  })
    .composite([{ input: await pixels(320, 640).png().toBuffer(), left: 0, top: 0 }])
    .png()
    .toBuffer()
  done(await savePhoto({ id, photo: asFile(half, 'photo.png', 'image/png') }))
  const answer = await ask(await photoOf(id))
  const data = await sharp(Buffer.from(await answer.arrayBuffer()))
    .raw()
    .toBuffer()
  const alphaAt = (x: number) => data[(320 * 640 + x) * 4 + 3]
  expect([alphaAt(100), alphaAt(540)]).toEqual([255, 0])
})
