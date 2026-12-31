import { expect, test } from 'vitest'
import { isSlug, makeSlug } from './slug'

test.each([
  ['Build your first website', 'build-your-first-website'],
  ['  C++ & Café: day 2! ', 'c-cafe-day-2'],
  ['वेबसाइट बनाउने', ''],
  [`${'long '.repeat(30)}`, 'long-long-long-long-long-long-long-long-long-long-long-long'],
])('%s becomes %s', (title, slug) => {
  expect(makeSlug(title)).toBe(slug)
  if (slug) expect(isSlug(slug)).toBe(true)
})
