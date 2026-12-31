import { expect, test } from 'vitest'
import { signatureOf } from './cloudinary'
import { readCloudinaryUrl } from './cloudinary-url'

test('signs like the example in the documentation of Cloudinary', () => {
  // https://cloudinary.com/documentation/authentication_signatures#manual_signature_generation
  const values = { timestamp: '1315060510' }
  expect(signatureOf(values, 'abcd', 'sha1')).toBe('a21ad0f63beb4de2e5575204b79ab90bffb02c10')
  expect(signatureOf(values, 'abcd')).toBe(
    '5652e549a70bdc03f73a633a23b7d3f3b067d72fff26dd15b25997f46fdf6439',
  )
})

test('the order of the values does not matter, and no value can pretend to be two', () => {
  const sign = (values: Record<string, string>) => signatureOf(values, 'abcd')
  expect(sign({ public_id: 'a', invalidate: 'true' })).toBe(
    sign({ invalidate: 'true', public_id: 'a' }),
  )
  expect(sign({ a: '1&b=2' })).not.toBe(sign({ a: '1', b: '2' }))
})

test('reads the address from their dashboard, and nothing that only looks like it', () => {
  expect(readCloudinaryUrl('cloudinary://123:se-cr_et@my-cloud')).toEqual({
    key: '123',
    secret: 'se-cr_et',
    cloud: 'my-cloud',
  })
  for (const wrong of [
    undefined,
    '',
    'CLOUDINARY_URL=cloudinary://123:secret@my-cloud',
    'cloudinary://<your_api_key>:<your_api_secret>@my-cloud',
    'cloudinary://123:secret@',
    'cloudinary://123:secret@my-cloud/evil; script-src *',
    'https://123:secret@my-cloud',
  ]) {
    expect(readCloudinaryUrl(wrong)).toBeNull()
  }
})
