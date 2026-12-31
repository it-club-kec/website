import { expect, test } from 'vitest'
import { byMonth, daysOf, momentsOf, readWhen } from './months'

test('only a year or a month counts', () => {
  expect(
    ['2027', '2027-02', '2027-13', '1999', '2027-2', ['2027'], undefined].map(readWhen),
  ).toEqual(['2027', '2027-02', undefined, undefined, undefined, undefined, undefined])
})

test('a month ends where the next one starts, in Nepal', () => {
  expect(daysOf('2027-12')).toEqual(['2027-12-01', '2028-01-01'])
  expect(daysOf('2027')).toEqual(['2027-01-01', '2028-01-01'])
  expect(momentsOf('2027-02')).toEqual(['2027-01-31T18:15:00.000Z', '2027-02-28T18:15:00.000Z'])
})

test('rows stand under their month in Nepal and keep their order', () => {
  const rows = [
    '2027-01-31T18:30:00Z',
    '2027-02-01T00:00:00Z',
    '2027-01-31T18:00:00Z',
    '2026-12-05',
  ]
  const groups = byMonth(rows, (row) => row)
  expect(groups.map(({ name, rows }) => [name, rows.length])).toEqual([
    ['February 2027', 2],
    ['January 2027', 1],
    ['December 2026', 1],
  ])
})
