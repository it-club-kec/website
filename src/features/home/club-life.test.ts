import { expect, test } from 'vitest'
import { fillPlaces } from './club-life'

const [a, b, c, d] = [1, 2, 3, 4].map((id) => ({ id })) as [
  { id: number },
  { id: number },
  { id: number },
  { id: number },
]

test('without a choice the latest photos show', () => {
  expect(fillPlaces([null, null, null], [d, c, b, a])).toEqual([d, c, b])
})

test('a chosen photo keeps its place and shows only once', () => {
  expect(fillPlaces([null, d, null], [d, c, b, a])).toEqual([c, d, b])
  expect(fillPlaces([a, b, c], [d, c, b, a])).toEqual([a, b, c])
})

test('a place stays empty when there are too few', () => {
  expect(fillPlaces([null, null, null], [a])).toEqual([a, null, null])
  expect(fillPlaces([], [])).toEqual([null, null, null])
})
