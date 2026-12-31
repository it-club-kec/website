import { expect, test } from 'vitest'
import { drawnCover } from '@/lib/picture'
import { pageMetadata } from './metadata'

test('a drawn cover is shared as a PNG, because no social network shows an SVG', () => {
  const { openGraph } = pageMetadata({ path: '/blog/x', picture: drawnCover('ctf-color') })
  expect(openGraph.images).toEqual({ url: '/art/share/ctf-color.png', width: 1200, height: 630 })
})

test('an uploaded cover is shared as it is', () => {
  const picture = { src: 'https://files.test/a.webp', width: 1600, height: 900, alt: 'A room' }
  const { openGraph } = pageMetadata({ path: '/blog/x', picture })
  expect(openGraph.images).toMatchObject({ url: picture.src, width: 1600, alt: 'A room' })
})

test('a search title that already names the club does not get the name twice', () => {
  const page = { title: 'About', path: '/about' }
  expect(pageMetadata({ ...page, inSearch: 'About KEC IT Club' }).title).toEqual({
    absolute: 'About KEC IT Club',
  })
  expect(pageMetadata({ ...page, inSearch: 'About us' }).title).toBe('About us')
})

test('a page without words of its own still says what the club is', () => {
  const { description, openGraph } = pageMetadata({ path: '/', description: '' })
  expect(description).toMatch(/students of Kathmandu/)
  expect(openGraph.title).toBe('KEC IT Club')
})
