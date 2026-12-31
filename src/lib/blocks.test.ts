import { expect, test } from 'vitest'
import { readBlocks, safeLink } from './blocks'

test.each(['https://kec.edu.np', '/events/first?x=1#top', 'mailto:club@example.test'])(
  'allows %s',
  (link) => expect(safeLink.safeParse(link).success).toBe(true),
)

test.each([
  'javascript:alert(1)',
  'JaVaScRiPt:alert(1)',
  ' https://a.b',
  '//evil.test',
  '/\\evil.test',
  '/a\\b',
  'http://plain.test',
  'data:text/html,x',
  'https://a.b\nc',
])('refuses %j', (link) => expect(safeLink.safeParse(link).success).toBe(false))

test('leaves out a broken block and keeps the rest', () => {
  const good = { type: 'heading', text: 'Hello' }
  const stored = [
    good,
    { type: 'html', html: '<script>' },
    { ...good, onclick: 'x' },
    { type: 'text', text: [{ text: 'a', link: 'javascript:1' }] },
    null,
  ]
  expect(readBlocks(stored)).toEqual([good])
  expect(readBlocks('no')).toEqual([])
})
