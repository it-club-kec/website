import { expect, test } from 'vitest'
import { env } from './env'
import { coverPicture, uploadedPicture } from './media'

const row = { bucket: 'site', path: 'made-up/lab.webp', alt: 'A lab', width: 1200, height: 675 }
const folder = `${env.SUPABASE_URL}/storage/v1/object/public/site/made-up`

test('an uploaded picture has a full and a small address', () => {
  expect(uploadedPicture(row)).toEqual({
    src: `${folder}/lab.webp`,
    small: `${folder}/lab-small.webp`,
    width: 1200,
    height: 675,
    alt: 'A lab',
  })
})

test('a photo at Cloudinary shows nothing when its settings are gone', () => {
  expect(uploadedPicture({ ...row, bucket: 'gallery', store: 'cloudinary' })).toBeNull()
  expect(uploadedPicture({ ...row, store: 'supabase' })?.src).toBe(`${folder}/lab.webp`)
})

test('a drawing takes its place when there is none', () => {
  expect(uploadedPicture({ ...row, width: null })).toBeNull()
  expect(coverPicture(null, 'ctf-color')).toEqual({
    src: '/art/covers/ctf-color.svg',
    width: 384,
    height: 216,
    alt: '',
  })
})

test('a gallery photo is never a cover, because its album may not be agreed to', () => {
  const photo = { bucket: 'gallery', path: 'a.webp', alt: 'People', width: 800, height: 600 }
  expect(coverPicture(photo, 'ctf-color').src).toBe('/art/covers/ctf-color.svg')
  expect(coverPicture({ ...photo, bucket: 'site' }, 'ctf-color').alt).toBe('People')
})
