import sharp from 'sharp'
import { describe, expect, it, vi } from 'vitest'
import { cleanSignature, lock, unlock } from './signatures'

vi.mock('../db/admin', () => ({ adminDb: {} }))

const drawing = (paper: string, ink = '#223', extra = '') =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><rect width="600" height="300" fill="${paper}"/>${extra}<path d="M80 200C160 40 240 40 260 180S420 240 520 90" stroke="${ink}" stroke-width="8" fill="none"/></svg>`,
    ),
  )

describe('a signature in the file storage', () => {
  const picture = Buffer.from('Sample signature')

  it('opens only with its own name and only unchanged', () => {
    const file = lock(picture, 'one.bin')
    expect(unlock(file, 'one.bin')).toEqual(picture)
    expect(() => unlock(file, 'two.bin')).toThrow('signature_unreadable')
    for (const at of [0, 5, 20, file.length - 1]) {
      const changed = Buffer.from(file)
      changed[at]! ^= 1
      expect(() => unlock(changed, 'one.bin')).toThrow('signature_unreadable')
    }
    expect(() => unlock(file.subarray(0, 20), 'one.bin')).toThrow('signature_unreadable')
  })

  it('never looks the same twice and never shows its content', () => {
    const [first, second] = [lock(picture, 'one.bin'), lock(picture, 'one.bin')]
    expect(first.equals(second)).toBe(false)
    expect(first.includes('Sample')).toBe(false)
  })
})

describe('the picture of a signature', () => {
  it.each(['#ffffff', '#d8d4c8'])('becomes ink without the paper %s', async (paper) => {
    const { data, info } = await sharp(await cleanSignature(await drawing(paper).jpeg().toBuffer()))
      .raw()
      .toBuffer({ resolveWithObject: true })
    expect(info.channels).toBe(4)
    // Cut to the ink, with nothing in the corners.
    expect(info.width).toBeLessThan(470)
    expect(data[3]).toBeLessThan(40)
    expect(data.some((dot, at) => at % 4 === 3 && dot === 255)).toBe(true)
  })

  it('works for a drawing on nothing', async () => {
    const png = await drawing('none').png().toBuffer()
    expect((await sharp(await cleanSignature(png)).metadata()).hasAlpha).toBe(true)
  })

  it.each([
    ['an empty paper', () => drawing('#fff', '#fff').png().toBuffer()],
    ['a black picture', () => drawing('#000', '#000').png().toBuffer()],
    ['something else', async () => Buffer.from('<svg onload="x"/>')],
    ['a broken file', async () => Buffer.from('\x89PNG\r\n\x1a\nnothing', 'latin1')],
  ])('refuses %s', async (_, make) => {
    await expect(make().then(cleanSignature)).rejects.toMatchObject({ problem: 'invalid' })
  })
})
