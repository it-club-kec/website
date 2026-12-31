import { expect, test } from 'vitest'
import { movedBy } from './team-words'

test('moves one place and stops at both ends', () => {
  const list = ['a', 'b', 'c']
  expect(movedBy(list, 1, -1)).toEqual(['b', 'a', 'c'])
  expect(movedBy(list, 1, 1)).toEqual(['a', 'c', 'b'])
  expect(movedBy(list, 0, -1)).toBe(list)
  expect(movedBy(list, 2, 1)).toBe(list)
  expect(list).toEqual(['a', 'b', 'c'])
})
