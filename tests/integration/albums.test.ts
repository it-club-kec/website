import { afterAll, expect, test, vi } from 'vitest'
import {
  addPhotos,
  createAlbum,
  findAlbumPhotos,
  orderPhotos,
  restoreAlbum,
  saveAlbum,
  takeDownPhoto,
  trashAlbum,
} from '@/features/gallery/actions'
import { albumBySlug } from '@/features/gallery/queries'
import { albumForStaff } from '@/features/gallery/staff'
import { saveClubLife } from '@/features/home/actions'
import { clubLife } from '@/features/home/queries'
import { readClubLife } from '@/features/home/read-club-life'
import { removePicture, uploadPicture } from '@/features/media/actions'
import { bringBack } from '@/features/staff/activity-actions'
import { adminDb } from '@/lib/db/admin'
import { handlers } from '@/lib/jobs/handlers'
import { removeAlbums } from '../support/albums'
import { logIn, logInWithApp, makePerson, removePeople, sql, tag } from '../support/people'
import { asFile, pixels } from '../support/pictures'
import { makeEvent, mine, removeMine } from '../support/registrations'

afterAll(async () => {
  await removeAlbums(mine)
  removeMine()
  removePeople()
})

function data<T>(answer: { ok: true; data: T } | { ok: false; message: string }) {
  if (!answer.ok) throw new Error(answer.message)
  return answer.data
}
async function upload() {
  const file = asFile(
    await pixels(90, 60, `#${tag().slice(0, 6)}`)
      .jpeg()
      .toBuffer(),
  )
  return data(await uploadPicture({ file, alt: '', bucket: 'gallery' }))
}
/** An album of a made-up event, with photos that wait. */
async function makeAlbum(photos: number) {
  const event = makeEvent()
  const { id } = data(await createAlbum({ event: event.id }))
  const pictures = []
  for (let n = 0; n < photos; n++) pictures.push(await upload())
  if (photos > 0) data(await addPhotos({ album: id, pictures: pictures.map(({ id }) => id) }))
  return { id, slug: event.slug, event: event.id, pictures }
}
const now = async (id: number) => (await albumForStaff({ id }))!
async function save(id: number, change: object = {}) {
  const { version, words, photos } = await now(id)
  return saveAlbum({ id, version, ...words, photos: photos.map(({ id }) => id), ...change })
}
const shown = async (slug: string) => (await albumBySlug(slug))?.photos.map(({ src }) => src)

test('an album goes out only with photos and the yes of the people in them', async () => {
  await logInWithApp(await makePerson('maintainer'))
  const { id, slug, event, pictures } = await makeAlbum(2)
  expect(data(await createAlbum({ event }))).toEqual({ id })
  expect((await now(id)).words).toMatchObject({ title: 'Made up event', show: false })
  expect(await shown(slug)).toBeUndefined()

  expect(await save(id, { show: true })).toMatchObject({
    problem: 'invalid',
    fields: { agreed: expect.stringContaining('Ask the people') },
  })
  const summary = 'Forty people, forty pages.'
  expect(await save(id, { show: true, agreed: true, summary })).toMatchObject({
    ok: true,
    data: { saved: true, current: { show: true, agreed: true, summary } },
  })
  expect(await shown(slug)).toEqual(pictures.map(({ src }) => src))
  expect((await albumBySlug(slug))?.summary).toBe(summary)
  expect((await now(id)).agreedAt).toBeTruthy()

  const late = await upload()
  data(await addPhotos({ album: id, pictures: [late.id] }))
  expect((await now(id)).words.agreed).toBe(false)
  expect(await shown(slug)).toHaveLength(2)
  data(await save(id, { agreed: true }))
  const [first, second, third] = (await now(id)).photos.map(({ id }) => id)
  data(await orderPhotos({ album: id, photos: [third!, first!, second!] }))
  expect((await shown(slug))?.[0]).toBe(late.src)

  data(await save(id, { show: false }))
  expect(await shown(slug)).toBeUndefined()

  const empty = await makeAlbum(0)
  expect(await save(empty.id, { show: true, agreed: true })).toMatchObject({
    problem: 'refused',
    message: expect.stringContaining('Add a photo first'),
  })
})

test('an old page saves nothing and gets what is there now', async () => {
  await logInWithApp(await makePerson('maintainer'))
  const { id } = await makeAlbum(0)
  const { version } = await now(id)
  data(await save(id, { title: 'First' }))
  expect(await save(id, { title: 'Second', version })).toMatchObject({
    ok: true,
    data: { saved: false, version: version + 1, current: { title: 'First' } },
  })
})

test('a photo that somebody else added comes down, and its address opens no more', async () => {
  await logInWithApp(await makePerson('maintainer'))
  const { id, slug, pictures } = await makeAlbum(2)
  data(await save(id, { show: true, agreed: true }))
  const { src, small = '', id: media } = pictures[0]!
  const opens = async () =>
    Promise.all([src, small].map(async (address) => (await fetch(`${address}?${tag()}`)).status))
  expect(await opens()).toEqual([200, 200])

  await logInWithApp(await makePerson('maintainer'))
  data(await takeDownPhoto({ photo: (await now(id)).photos[0]!.id }))
  expect(await shown(slug)).toEqual([pictures[1]!.src])
  const key = `files.delete/media/${media}`
  const [payload = '', priority] = sql(
    `select payload, priority from private.jobs where idempotency_key = '${key}'`,
  ).split('|')
  expect(priority).toBe('1')
  // While the storage is away, the job waits as long as it takes.
  const away = vi.spyOn(adminDb.storage, 'from').mockReturnValue({
    remove: async () => ({ data: null, error: new Error('away') }),
  } as never)
  expect(await handlers['files.delete']!(JSON.parse(payload), true)).toMatchObject({
    result: 'later',
  })
  away.mockRestore()
  expect(await handlers['files.delete']!(JSON.parse(payload), false)).toEqual({ result: 'done' })
  expect((await opens()).every((status) => status >= 400)).toBe(true)
  sql(`delete from private.jobs where idempotency_key = '${key}'`)
})

test('the trash takes an album off the site, and it comes back as a draft', async () => {
  await logInWithApp(await makePerson('maintainer'))
  const { id, slug, event } = await makeAlbum(1)
  data(await save(id, { show: true, agreed: true }))
  data(await trashAlbum({ id }))
  expect(await shown(slug)).toBeUndefined()
  const other = data(await createAlbum({ event }))
  expect(await restoreAlbum({ id })).toMatchObject({
    problem: 'refused',
    message: expect.stringContaining('new album'),
  })
  data(await trashAlbum(other))
  data(await restoreAlbum({ id }))
  expect(await now(id)).toMatchObject({ isPublished: false })

  // The same from the page Activity.
  data(await trashAlbum({ id }))
  await logInWithApp(await makePerson('admin'))
  expect(await bringBack({ table: 'albums', id })).toMatchObject({ ok: true })
  expect(await bringBack({ table: 'albums', id })).toMatchObject({ problem: 'refused' })
  expect(await now(id)).toMatchObject({ isPublished: false })
})

test('without the right to run events nothing here works', async () => {
  await logInWithApp(await makePerson('maintainer'))
  const { id, event } = await makeAlbum(1)
  const album = await now(id)
  const photo = album.photos[0]!.id
  await logIn(await makePerson('writer'))
  const words = { ...album.words, version: album.version, photos: [photo] }
  for (const answer of [
    await createAlbum({ event }),
    await createAlbum({ title: 'Mine', heldOn: '2026-01-02' }),
    await saveAlbum({ id, ...words, show: true, agreed: true }),
    await addPhotos({ album: id, pictures: [1] }),
    await orderPhotos({ album: id, photos: [photo] }),
    await takeDownPhoto({ photo }),
    await trashAlbum({ id }),
    await restoreAlbum({ id }),
  ]) {
    expect(answer).toMatchObject({ problem: 'not_allowed' })
  }
})

test('Home shows the chosen photos, and the latest ones where nothing is chosen', async () => {
  await logInWithApp(await makePerson('maintainer'))
  const { id, slug, pictures } = await makeAlbum(4)
  const [a, b, c, d] = pictures.map((picture) => picture.id) as [number, number, number, number]
  const choose = (...ids: (number | '')[]) => {
    const [place1, place2, place3] = ids.map(String) as [string, string, string]
    return saveClubLife({ place1, place2, place3 })
  }
  const home = async () => (await clubLife()).map((photo) => photo?.id)
  const before = sql('select place, media_id from public.home_photos')
  sql('delete from public.home_photos')
  try {
    // Nobody confirmed the album yet, so its photos are neither found nor taken.
    expect(await home()).not.toContain(d)
    expect(await choose(a, '', '')).toMatchObject({ problem: 'refused' })
    data(await save(id, { show: true, agreed: true }))
    expect(await home()).toEqual([d, c, b])
    data(await choose('', a, ''))
    expect(await home()).toEqual([d, a, c])
    expect((await clubLife())[1]?.album).toMatchObject({ slug })

    const found = data(await findAlbumPhotos({ text: 'made up event' }))
    expect(found.pictures.map((photo) => photo.id)).toEqual(expect.arrayContaining([a, b, c, d]))
    expect(data(await findAlbumPhotos({ text: `no such album ${tag()}` })).pictures).toEqual([])

    data(await trashAlbum({ id }))
    expect((await readClubLife()).chosen).toEqual([null, null, null])
    expect(await home()).not.toContain(a)
    const event = makeEvent()
    const file = asFile(
      await pixels(90, 60, `#${tag().slice(0, 6)}`)
        .jpeg()
        .toBuffer(),
    )
    const cover = data(await uploadPicture({ file, alt: 'Made up cover' })).id
    const other = async (state: string) => {
      sql(`update public.events set cover_id = ${cover}, state = '${state}',
        starts_at = '2090-01-01', ends_at = '2090-01-02' where id = ${event.id}`)
      return (await readClubLife()).latest.some((photo) => photo.id === cover)
    }
    expect([await other('draft'), await other('published')]).toEqual([false, true])
    sql(`update public.events set cover_id = null where id = ${event.id}`)
    sql(`update public.media set deleted_at = now() where id = ${cover}`)
    data(await removePicture({ id: cover }))

    await logIn(await makePerson('writer'))
    expect(await choose('', '', '')).toMatchObject({ problem: 'not_allowed' })
    expect(await findAlbumPhotos({ text: '' })).toMatchObject({ problem: 'not_allowed' })
  } finally {
    sql('delete from public.home_photos')
    for (const line of before.split('\n').filter(Boolean)) {
      sql(`insert into public.home_photos values (${line.replaceAll('|', ', ')})`)
    }
  }
})
