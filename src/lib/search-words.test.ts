import { expect, test } from 'vitest'
import { wordFilters } from './db/search'
import { searchWords } from './search-words'

test('the same words are the same search, however they were typed', () => {
  expect(searchWords('  Git   and\n GitHub ')).toBe('Git and GitHub')
  expect(searchWords('Cafe\u0301')).toBe('Café')
  expect(searchWords('a\0b\ud800')).toBe('ab')
  expect(searchWords(['two', 'words'])).toBe('')
  expect(searchWords(undefined)).toBe('')
  const long = searchWords(`${'a'.repeat(99)} bcd`)
  expect(long).toBe('a'.repeat(99))
  expect(searchWords(long)).toBe(long)
  expect(searchWords('क '.repeat(50))).toBe(Array(10).fill('क').join(' '))
})

test('every word has to stand somewhere, and special signs are only letters', () => {
  const texts = ['title', 'place']
  expect(wordFilters('', { texts })).toEqual([])
  expect(wordFilters('git lab', { texts })).toEqual([
    'title.imatch."git",place.imatch."git"',
    'title.imatch."lab",place.imatch."lab"',
  ])
  expect(wordFilters('a.b*', { texts: ['title'] })).toEqual([String.raw`title.imatch."a\\.b\\*"`])
  expect(wordFilters('"),(', { texts: ['title'] })).toEqual([String.raw`title.imatch."\"\\),\\("`])
})

test('a year finds a day in Nepal, and the start of a kind finds the kind', () => {
  expect(wordFilters('2026', { texts: ['title'], days: ['starts_at'] })).toEqual([
    'title.imatch."2026",and(starts_at.gte."2025-12-31T18:15:00.000Z",starts_at.lt."2026-12-31T18:15:00.000Z")',
  ])
  const names = { kind: { talk: 'Talk', workshop: 'Workshop', other: '' } }
  expect(wordFilters('WORK', { texts: ['title'], names })).toEqual([
    'title.imatch."WORK",kind.eq."workshop"',
  ])
})
