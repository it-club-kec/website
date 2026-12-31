import { expect, test } from 'vitest'
import type { Block } from '@/lib/blocks'
import { missingParts, readingMinutes } from './draft'

test('reading time counts every word people read', () => {
  const words = (count: number) => Array(count).fill('word').join(' ')
  const blocks: Block[] = [
    { type: 'heading', text: words(50) },
    { type: 'text', text: [{ text: words(300) }] },
    { type: 'list', ordered: false, items: [[{ text: words(100) }], [{ text: words(100) }]] },
    { type: 'code', title: '', code: words(50) },
  ]
  expect(readingMinutes(blocks)).toBe(3)
  expect(readingMinutes([])).toBe(1)
  expect(readingMinutes(Array(300).fill(blocks[1]))).toBe(120)
})

test('a summary and some content are needed for the site', () => {
  const full = {
    kind: 'guide',
    summary: 'Good.',
    blocks: [{ type: 'heading', text: 'One' }],
  } as const
  expect(missingParts({ ...full, blocks: [...full.blocks] })).toEqual({})
  expect(Object.keys(missingParts({ kind: 'article', summary: ' ', blocks: [] }))).toEqual([
    'summary',
    'blocks',
  ])
})
