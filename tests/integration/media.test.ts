import { updateTag } from 'next/cache'
import sharp from 'sharp'
import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  describePicture,
  findPictures,
  pictureUses,
  removePicture,
  restorePicture,
  trashPicture,
  uploadPicture,
} from '@/features/media/actions'
import { tags } from '@/lib/cache'
import { handlers } from '@/lib/jobs/handlers'
import { publicDb } from '@/lib/db/public'
import { logIn, logInWithApp, makePerson, removePeople, sql, tag } from '../support/people'
import { removePictures } from '../support/media'
import { asFile, bomb, phonePhoto, pixels } from '../support/pictures'
import { browser } from '../support/request'

const run = tag()
let count = 0
const alt = () => `Picture ${++count} -${run}`
/** Every test needs its own bytes, because the same picture twice is one picture. */
const color = () => `#${tag().slice(0, 6)}`
const jpeg = async (width = 900, height = 600) =>
  asFile(await pixels(width, height, color()).jpeg().toBuffer())

const rows = () => sql(`select count(*) from public.media where alt like '%-${run}'`)
const row = (id: number) =>
  sql(`select state, width, height, deleted_at is not null from public.media where id = ${id}`)
const address = (id: number, small = false) => {
  const path = sql(`select bucket || '/' || path from public.media where id = ${id}`)
  const file = small ? path.replace('.webp', '-small.webp') : path
  return `${process.env.SUPABASE_URL}/storage/v1/object/public/${file}`
}
const open = async (url: string) => {
  const answer = await fetch(url)
  return answer.ok
    ? { headers: answer.headers, bytes: Buffer.from(await answer.arrayBuffer()) }
    : null
}
async function upload(file?: File, words = alt()) {
  const answer = await uploadPicture({ file: file ?? (await jpeg()), alt: words })
  if (!answer.ok) throw new Error(`${answer.message} ${JSON.stringify(answer.fields)}`)
  return answer.data
}

beforeEach(() => {
  browser.cookies.clear()
  vi.mocked(updateTag).mockClear()
})
afterEach(() => vi.restoreAllMocks())
afterAll(async () => {
  await removePictures(run)
  removePeople()
})

test('a picture is written again in two sizes, turned the right way and without its place', async () => {
  const sent = await phonePhoto(color())
  expect((await sharp(sent).metadata()).exif?.length).toBeGreaterThan(0)
  await logIn(await makePerson('writer'))
  const picture = await upload(asFile(sent))

  expect(picture).toMatchObject({ width: 800, height: 1200, src: address(picture.id) })
  expect(picture.small).toBe(address(picture.id, true))
  expect(picture.src).toMatch(/\/site\/[0-9a-f]{32}\.webp$/)
  const [full, small] = [await open(picture.src), await open(picture.small!)]
  expect(full?.headers.get('content-type')).toBe('image/webp')
  expect(full?.headers.get('cache-control')).toContain('max-age=3600')
  for (const [file, width] of [
    [full, 800],
    [small, 640],
  ] as const) {
    const found = await sharp(file!.bytes).metadata()
    expect(found).toMatchObject({ format: 'webp', width })
    expect([found.exif, found.xmp, found.iptc, found.orientation]).toEqual(Array(4).fill(undefined))
  }
  expect(row(picture.id)).toBe('ready|800|1200|f')
})

test('a wide picture gets at most 1920 px, a tiny one is not made larger', async () => {
  await logInWithApp(await makePerson('maintainer'))
  expect(await upload(await jpeg(3000, 1500))).toMatchObject({ width: 1920, height: 960 })
  const tiny = await upload(await jpeg(60, 40))
  expect(tiny).toMatchObject({ width: 60, height: 40 })
  expect((await sharp((await open(tiny.small!))!.bytes).metadata()).width).toBe(60)
})

test('PNG and WebP work too, and what is see-through stays so', async () => {
  await logIn(await makePerson('writer'))
  const clear = { r: 0, g: 0, b: Number(`0x${tag().slice(0, 2)}`), alpha: 0 }
  const make = () => sharp({ create: { width: 90, height: 70, channels: 4, background: clear } })
  for (const bytes of [await make().png().toBuffer(), await make().webp().toBuffer()]) {
    const { src } = await upload(asFile(bytes, 'x.png', 'image/png'))
    expect((await sharp((await open(src))!.bytes).metadata()).hasAlpha).toBe(true)
  }
})

test('what is no picture is refused by its content, whatever it is called', async () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><script>alert(1)</script></svg>`
  const good = Buffer.from(await (await jpeg()).arrayBuffer())
  const gif = await pixels(9, 9).gif().toBuffer()
  const tiff = await pixels(9, 9).tiff().toBuffer()
  const before = rows()
  await logIn(await makePerson('writer'))
  const files = {
    'a renamed HTML file': asFile('<!doctype html><script>alert(1)</script>'),
    'an SVG': asFile(svg, 'logo.svg', 'image/svg+xml'),
    'an SVG that says it is a PNG': asFile(svg, 'logo.png', 'image/png'),
    'a GIF': asFile(gif),
    'a TIFF': asFile(tiff),
    'only the first bytes of a picture': asFile(good.subarray(0, 12)),
    'half a picture': asFile(good.subarray(0, good.length / 2)),
    'nothing at all': asFile(''),
    'a small file with 900 million pixels': asFile(bomb(), 'x.png', 'image/png'),
    'more than 8 million pixels': await jpeg(4000, 2001),
    'a huge file': asFile(Buffer.concat([good, Buffer.alloc(1_000_000)])),
  }
  for (const [name, file] of Object.entries(files)) {
    const answer = await uploadPicture({ file, alt: alt() })
    expect(answer, name).toMatchObject({ problem: 'invalid', fields: { file: expect.any(String) } })
  }
  const wrong = { file: 'https://example.test/x.jpg' as unknown as File, alt: alt() }
  expect(await uploadPicture(wrong)).toMatchObject({ problem: 'invalid' })
  const extra = { file: await jpeg(), alt: alt(), path: 'made-up/lab.webp', state: 'ready' }
  expect(await uploadPicture(extra)).toMatchObject({ problem: 'invalid' })
  expect(rows()).toBe(before)
})

test('every picture of the site needs a description', async () => {
  await logIn(await makePerson('writer'))
  const file = await jpeg()
  for (const words of ['', '   ', 'x'.repeat(301)]) {
    expect(await uploadPicture({ file, alt: words })).toMatchObject({
      fields: { alt: expect.any(String) },
    })
  }
})

test('nobody without a role uploads, and a writer adds no album photo', async () => {
  const file = await jpeg()
  const callers = [
    [null, 'login'],
    [await makePerson(null), 'not_allowed'],
    [await makePerson('admin', 'disabled'), 'not_allowed'],
    [await makePerson('admin'), 'second_step'],
  ] as const
  for (const [person, problem] of callers) {
    browser.cookies.clear()
    if (person) await (problem === 'second_step' ? logIn : logInWithApp)(person)
    expect(await uploadPicture({ file, alt: alt() })).toMatchObject({ problem })
    expect(await findPictures({ text: '' })).toMatchObject({ problem })
  }
  await logIn(await makePerson('writer'))
  const photo = { file, alt: '', bucket: 'gallery' as const }
  expect(await uploadPicture(photo)).toMatchObject({ problem: 'not_allowed' })
  await logInWithApp(await makePerson('maintainer'))
  const answer = await uploadPicture({ ...photo, alt: alt() })
  expect(answer).toMatchObject({ ok: true })
  const { headers } = (await open(answer.ok ? answer.data.src : ''))!
  expect(headers.get('cache-control')).toContain('max-age=3600')
})

test('the same picture twice, also at the same moment, is one picture', async () => {
  await logIn(await makePerson('writer'))
  const file = await jpeg()
  const words = alt()
  const [one, two] = await Promise.all([upload(file, words), upload(file, words)])
  const three = await upload(file)
  expect([two.id, three.id]).toEqual([one.id, one.id])
  expect(three).toMatchObject({ alt: words, wasThere: true })
  await logIn(await makePerson('writer'))
  expect((await upload(file)).id).not.toBe(one.id)
})

test('an upload that stops halfway shows nothing, and trying again finishes it', async () => {
  await logIn(await makePerson('writer'))
  const file = await jpeg()
  const words = alt()
  const send = globalThis.fetch
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) =>
    String(input).includes('-small.webp') ? Promise.reject(new Error('gone')) : send(input, init),
  )
  vi.spyOn(console, 'error').mockImplementation(() => {})
  expect(await uploadPicture({ file, alt: words })).toMatchObject({ problem: 'failed' })
  vi.restoreAllMocks()
  const id = Number(sql(`select id from public.media where alt = '${words}'`))
  expect(row(id)).toBe('pending|||f')
  expect((await publicDb.from('media').select('id').eq('id', id)).data).toEqual([])
  const found = await findPictures({ text: words })
  expect(found).toMatchObject({ ok: true, data: { pictures: [] } })

  const better = alt()
  expect(await uploadPicture({ file, alt: better })).toMatchObject({ data: { id, alt: better } })
  expect(row(id)).toBe('ready|900|600|f')
  expect(sql(`select alt from public.media where id = ${id}`)).toBe(better)
})

test('people find pictures by their description, and never an album photo', async () => {
  await logInWithApp(await makePerson('maintainer'))
  const picture = await upload()
  const photo = await uploadPicture({ file: await jpeg(), alt: picture.alt, bucket: 'gallery' })
  expect(photo.ok).toBe(true)
  const find = async (text: string) => {
    const answer = await findPictures({ text })
    return answer.ok ? answer.data.pictures.map(({ id }) => id) : answer.problem
  }
  expect(await find(picture.alt.toUpperCase())).toEqual([picture.id])
  expect(await find('')).toContain(picture.id)
  for (const text of [`%${run}`, `*${run}`, '_', `\\`, `",id.gt.0`]) {
    expect(await find(text), text).toEqual([])
  }
})

test('the owner or an admin changes the words, others do not', async () => {
  const [owner, other] = [await makePerson('writer'), await makePerson('maintainer')]
  await logIn(owner)
  const { id } = await upload()
  const change = (words: string, version: number) => describePicture({ id, version, alt: words })
  const words = alt()
  const version = Number(sql(`select version from public.media where id = ${id}`))
  expect(await change(words, version)).toMatchObject({ ok: true })
  expect(await change('Late', version)).toMatchObject({ problem: 'changed' })
  await logInWithApp(other)
  expect(await change('Mine now', version + 1)).toMatchObject({ problem: 'not_allowed' })
  await logInWithApp(await makePerson('admin'))
  expect(await change(words, version + 1)).toMatchObject({ ok: true })
  expect(sql(`select alt from public.media where id = ${id}`)).toBe(words)
})

test('the site forgets the old words and the picture, and nothing when nothing changed', async () => {
  const cleared = () => vi.mocked(updateTag).mock.calls.splice(0).flat()
  await logIn(await makePerson('writer'))
  const { id } = await upload()
  const version = Number(sql(`select version from public.media where id = ${id}`))
  expect(cleared()).toEqual([])
  await describePicture({ id, version, alt: alt() })
  expect(cleared()).toEqual([tags.media()])
  await trashPicture({ id })
  expect(cleared()).toEqual([tags.media()])
  await restorePicture({ id })
  expect(cleared()).toEqual([tags.media()])
  await logIn(await makePerson('writer'))
  await trashPicture({ id })
  expect(cleared()).toEqual([])
})

test('trash, restore and remove follow the list in the PRD, and both files go', async () => {
  const [owner, other] = [await makePerson('maintainer'), await makePerson('writer')]
  await logInWithApp(owner)
  const file = await jpeg()
  const { id, src, small } = await upload(file)
  await logIn(other)
  for (const act of [trashPicture, restorePicture, removePicture]) {
    expect(await act({ id })).toMatchObject({ problem: 'not_allowed' })
  }
  await logInWithApp(owner)
  expect(await removePicture({ id })).toMatchObject({ problem: 'not_allowed' })
  expect(await trashPicture({ id })).toMatchObject({ ok: true })
  expect(await trashPicture({ id })).toMatchObject({ ok: true })
  expect(row(id)).toBe('ready|900|600|t')
  expect(await restorePicture({ id })).toMatchObject({ ok: true })
  expect(row(id)).toBe('ready|900|600|f')

  await trashPicture({ id })
  const again = await upload(file)
  expect(again.id).not.toBe(id)
  expect(await restorePicture({ id })).toMatchObject({
    problem: 'refused',
    message: expect.stringContaining('again'),
  })
  expect(await open(src)).not.toBeNull()
  await logInWithApp(await makePerson('admin'))
  expect(await removePicture({ id })).toMatchObject({ ok: true })
  expect(await removePicture({ id })).toMatchObject({ ok: true })
  const job = sql(
    `delete from private.jobs where idempotency_key = 'files.delete/media/${id}' returning payload`,
  )
  expect(await handlers['files.delete']?.(JSON.parse(job), false)).toEqual({ result: 'done' })
  expect([await open(src), await open(small!)]).toEqual([null, null])
  expect(await open(again.src)).not.toBeNull()
})

test('before it goes, people see where a picture is used', async () => {
  const writer = await makePerson('writer')
  await logIn(writer)
  const { id } = await upload()
  expect(await pictureUses({ id })).toEqual({ ok: true, data: [] })
  sql(`insert into public.posts (kind, slug, title, author, cover_id)
    values ('guide', 'media-${run}', 'With a cover', '${writer.id}', ${id})`)
  expect(await pictureUses({ id })).toEqual({
    ok: true,
    data: [{ kind: 'guide', title: 'With a cover', isPublic: false }],
  })
  await logInWithApp(await makePerson('maintainer'))
  expect(await pictureUses({ id })).toMatchObject({ data: [{ title: null }] })
  sql(`delete from public.posts where slug = 'media-${run}'`)
})

test('a community writer finds only their own pictures', async () => {
  const [club, guest] = [await makePerson('writer'), await makePerson('writer')]
  sql(`update public.staff_accounts set writer_from = 'community' where user_id = '${guest.id}'`)
  for (const { id } of [club, guest]) {
    sql(`insert into public.media (owner, bucket, path, alt, state, width, height)
      values ('${id}', 'site', 'made-up/${id}.webp', 'Whose ${id} -${run}', 'ready', 10, 10)`)
  }
  const found = async () => {
    const answer = await findPictures({ text: run })
    return (
      answer.ok && answer.data.pictures.flatMap(({ alt }) => alt.match(/Whose (\S+)/)?.[1] ?? [])
    )
  }
  await logIn(guest)
  expect(await found()).toEqual([guest.id])
  browser.cookies.clear()
  await logIn(club)
  expect(await found()).toEqual([guest.id, club.id])
})

test('a writer changes no picture that a published page uses, and an admin does', async () => {
  const writer = await makePerson('writer')
  await logIn(writer)
  const { id } = await upload()
  sql(`insert into public.posts (kind, slug, title, author, cover_id, state, published_at)
    values ('guide', 'used-${run}', 'With a cover', '${writer.id}', ${id}, 'published', now())`)
  const version = () => Number(sql(`select version from public.media where id = ${id}`))
  const refused = {
    problem: 'refused',
    message: 'A published page uses this picture. Ask a lead writer or an admin.',
  }
  const before = version()
  expect(await describePicture({ id, version: before, alt: 'Buy this' })).toMatchObject(refused)
  expect(await trashPicture({ id })).toMatchObject(refused)
  expect(version()).toBe(before)
  await logInWithApp(await makePerson('admin'))
  expect(await trashPicture({ id })).toMatchObject({ ok: true })
  sql(`delete from public.posts where slug = 'used-${run}'`)
})
