import sharp from 'sharp'
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { removePicture, trashPicture, uploadPicture } from '@/features/media/actions'
import { handlers } from '@/lib/jobs/handlers'
import { startFakeCloudinary } from '../support/fake-cloudinary'
import { removePictures } from '../support/media'
import { logInWithApp, makePerson, removePeople, sql, tag } from '../support/people'
import { asFile, phonePhoto, pixels } from '../support/pictures'

const account = vi.hoisted(() => {
  const made = { key: '123456', secret: 'made-up_Secret', cloud: 'made-up-cloud' }
  process.env.CLOUDINARY_URL = `cloudinary://${made.key}:${made.secret}@${made.cloud}`
  return made
})

const run = tag()
const color = () => `#${tag().slice(0, 6)}`
const jpeg = async () => asFile(await pixels(900, 600, color()).jpeg().toBuffer())
const printed = vi.spyOn(console, 'error').mockImplementation(() => {})
let cloudinary: Awaited<ReturnType<typeof startFakeCloudinary>>

beforeAll(async () => {
  cloudinary = await startFakeCloudinary(account)
  await logInWithApp(await makePerson('maintainer'))
})
beforeEach(() => {
  cloudinary.next = []
  cloudinary.requests = []
  cloudinary.deleted = []
  printed.mockClear()
})
afterAll(async () => {
  await removePictures(run)
  sql(`delete from private.jobs where kind = 'photos.delete'`)
  removePeople()
  cloudinary.stop()
})

const send = (file: File, bucket: 'site' | 'gallery' = 'gallery') =>
  uploadPicture({ file, alt: `Photo -${run}`, bucket })
async function upload(file?: File) {
  const answer = await send(file ?? (await jpeg()))
  if (!answer.ok) throw new Error(answer.message)
  const { id } = answer.data
  const path = sql(`select path from public.media where id = ${id}`)
  return { ...answer.data, name: path.replace('.webp', ''), path }
}
const row = (id: number) => sql(`select state, store from public.media where id = ${id}`)
const remove = (path: string) => handlers['photos.delete']!({ path }, false)

test('a photo goes to Cloudinary in two sizes, without its place, and nowhere else', async () => {
  const photo = await upload(asFile(await phonePhoto(color())))
  const folder = `https://res.cloudinary.com/${account.cloud}/image/upload`
  expect(photo).toMatchObject({
    src: `${folder}/${photo.name}.webp`,
    small: `${folder}/${photo.name}-small.webp`,
    width: 800,
    height: 1200,
  })
  expect(row(photo.id)).toBe('ready|cloudinary')
  for (const [name, width] of [
    [photo.name, 800],
    [`${photo.name}-small`, 640],
  ] as const) {
    const found = await sharp(cloudinary.photos.get(name)).metadata()
    expect(found).toMatchObject({ format: 'webp', width })
    expect([found.exif, found.xmp]).toEqual([undefined, undefined])
  }
  expect(sql(`select count(*) from storage.objects where name like '${photo.name}%'`)).toBe('0')
  expect(JSON.stringify(cloudinary.requests)).not.toContain(account.secret)
})

test('a picture of the site stays in Supabase', async () => {
  const answer = await send(await jpeg(), 'site')
  expect(answer).toMatchObject({ data: { src: expect.stringContaining('/storage/v1/object/') } })
  expect(cloudinary.requests).toEqual([])
})

test.each(['is down', 'says too many', 'takes it and never answers', 'answers nonsense'] as const)(
  'when Cloudinary %s, nothing shows, and the second try works',
  async (behaviour) => {
    const file = await jpeg()
    cloudinary.next = [behaviour]
    expect(await send(file)).toMatchObject({
      problem: 'failed',
      message: 'The photo store does not answer. Nothing was added. Try again in a moment.',
    })
    const id = Number(
      sql(`select id from public.media where alt = 'Photo -${run}' order by id desc limit 1`),
    )
    // It says already where the files may lie, so cleaning up finds them.
    expect(row(id)).toBe('pending|cloudinary')
    const photo = await upload(file)
    expect(photo.id).toBe(id)
    expect(row(id)).toBe('ready|cloudinary')
    expect(cloudinary.photos.has(`${photo.name}-small`)).toBe(true)
  },
)

test('a wrong signature is refused, and neither the log nor the answer holds a secret', async () => {
  cloudinary.secret = 'another-secret'
  const answer = await send(await jpeg())
  cloudinary.secret = account.secret
  expect(answer).toMatchObject({ problem: 'failed' })
  const all = JSON.stringify([answer, printed.mock.calls])
  expect(all).toContain('401')
  for (const secret of [account.secret, account.key, 'String to sign']) {
    expect(all).not.toContain(secret)
  }
})

test('a removed photo goes in both sizes, everywhere, and a second time does no harm', async () => {
  const { id, name, path } = await upload()
  await trashPicture({ id })
  expect(await removePicture({ id })).toMatchObject({ ok: true })
  expect(
    sql(
      `select payload ->> 'path' from private.jobs where idempotency_key = 'photos.delete/media/${id}'`,
    ),
  ).toBe(path)

  // The first answer gets lost after one size is gone.
  cloudinary.next = ['takes it and never answers']
  expect(await remove(path)).toMatchObject({ result: 'later' })
  expect(await remove(path)).toEqual({ result: 'done' })
  expect(await remove(path)).toEqual({ result: 'done' })
  expect([...cloudinary.photos.keys()].filter((one) => one.startsWith(name))).toEqual([])
  expect(cloudinary.deleted).toContain(`${name} everywhere`)
  expect(cloudinary.deleted).toContain(`${name}-small everywhere`)
})

test('while Cloudinary is down, a deletion waits and is never given up', async () => {
  const { name, path } = await upload()
  for (const behaviour of ['is down', 'says too many', 'answers nonsense'] as const) {
    cloudinary.next = [behaviour]
    expect(await remove(path)).toMatchObject({ result: 'later' })
  }
  expect(await remove(path)).toEqual({ result: 'done' })
  expect(cloudinary.photos.has(name)).toBe(false)
})
