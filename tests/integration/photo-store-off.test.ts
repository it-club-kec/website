import { afterAll, expect, test, vi } from 'vitest'
import { uploadPicture } from '@/features/media/actions'
import { removePictures } from '../support/media'
import { logInWithApp, makePerson, removePeople, sql, tag } from '../support/people'
import { asFile, pixels } from '../support/pictures'

vi.hoisted(() => {
  process.env.CLOUDINARY_URL = ''
})

const run = tag()
const send = (file: File) => uploadPicture({ file, alt: `Photo -${run}`, bucket: 'gallery' })
const row = () =>
  sql(
    `select id, state, store from public.media where alt = 'Photo -${run}' order by id desc limit 1`,
  )
const jobOf = (id: string) =>
  sql(`select count(*) from private.jobs where idempotency_key = 'photos.delete/media/${id}'`)

afterAll(async () => {
  await removePictures(run)
  sql(`delete from private.jobs where kind = 'photos.delete'`)
  removePeople()
})

test('without its settings no photo goes to Cloudinary, also one that stopped halfway there', async () => {
  await logInWithApp(await makePerson('maintainer'))
  const file = asFile(
    await pixels(90, 60, `#${tag().slice(0, 6)}`)
      .jpeg()
      .toBuffer(),
  )
  const asked = vi.spyOn(globalThis, 'fetch')
  expect(await send(file)).toMatchObject({
    ok: true,
    data: { src: expect.stringContaining('/storage/v1/object/public/gallery/') },
  })
  const [first = ''] = row().split('|')
  expect(row()).toBe(`${first}|ready|supabase`)

  sql(`update public.media set state = 'pending', store = 'cloudinary' where id = ${first}`)
  expect(await send(file)).toMatchObject({ ok: true })
  const [second = ''] = row().split('|')
  expect(row()).toBe(`${second}|ready|supabase`)
  expect(second).not.toBe(first)
  expect(jobOf(first)).toBe('1')

  sql(`update public.media set store = 'cloudinary' where id = ${second}`)
  expect(await send(file)).toMatchObject({ problem: 'refused' })
  expect(asked.mock.calls.filter(([to]) => String(to).includes('cloudinary.com'))).toEqual([])
})
