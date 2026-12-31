import { expect, test } from 'vitest'
import {
  dateTile,
  formatAgo,
  formatAgoInside,
  formatIn,
  formatDay,
  formatTimes,
  formatWhen,
  fromNepalInput,
  nepalDay,
  nepalTime,
  toNepalInput,
} from './time'

test('shows Nepal time, whatever the clock of the computer', () => {
  const lateEvening = '2027-02-13T18:30:00Z'
  expect(formatDay(lateEvening)).toBe('14 February 2027')
  expect(dateTile(lateEvening)).toEqual({ day: '14', month: 'FEB' })
  expect(dateTile('2027-09-01T00:00:00Z').month).toBe('SEP')
})

test('writes a range on one day short and a longer one with both days', () => {
  expect(formatTimes('2027-02-14T04:15:00Z', '2027-02-14T07:15:00Z')).toBe('10:00 to 13:00')
  expect(formatTimes('2027-02-14T04:15:00Z', '2027-02-15T07:15:00Z')).toBe(
    '14 February, 10:00 to 15 February, 13:00',
  )
})

test('reads what staff type as Nepal time', () => {
  expect(fromNepalInput('2027-02-14', '10:00')).toBe('2027-02-14T04:15:00.000Z')
})

test('knows which day it is in Nepal', () => {
  expect(nepalDay(Date.parse('2027-02-13T18:14:59.999Z'))).toBe('2027-02-13')
  expect(nepalDay(Date.parse('2027-02-13T18:15:00Z'))).toBe('2027-02-14')
})

test('says how long ago something was, by the days of Nepal', () => {
  const now = Date.parse('2027-02-14T02:15:00Z') // 08:00 in Nepal
  expect(formatAgo('2027-02-14T02:14:30Z', now)).toBe('Just now')
  expect(formatAgo('2027-02-14T02:11:00Z', now)).toBe('4 minutes ago')
  expect(formatAgo('2027-02-14T01:00:00Z', now)).toBe('1 hour ago')
  expect(formatAgo('2027-02-13T18:14:00Z', now)).toBe('Yesterday')
  expect(formatAgo('2027-02-11T10:00:00Z', now)).toBe('3 days ago')
  expect(formatAgo('2027-02-01T10:00:00Z', now)).toBe('1 February 2027')
})

test.each([
  ['2027-02-14T04:15:20Z', 'in 1 minute'],
  ['2027-02-14T05:00:00Z', 'in 45 minutes'],
  ['2027-02-14T09:20:00Z', 'in 5 hours'],
  ['2027-02-14T18:20:00Z', 'tomorrow'],
  ['2027-02-17T04:15:00Z', 'in 3 days'],
])('%s is %s', (at, words) => {
  expect(formatIn(at, Date.parse('2027-02-14T04:15:00Z'))).toBe(words)
})

test('fills a field with Nepal time and reads the same moment back', () => {
  expect(toNepalInput('2027-02-13T18:30:00Z')).toBe('2027-02-14T00:15')
  expect(toNepalInput(null)).toBe('')
  expect(fromNepalInput('2027-02-14', '00:15')).toBe('2027-02-13T18:30:00.000Z')
})

test('says in the middle of a sentence how long ago it was', () => {
  const now = Date.parse('2027-02-14T04:15:00Z')
  expect(formatAgoInside('2027-02-13T04:15:00Z', now)).toBe('yesterday')
  expect(formatAgoInside('2027-02-01T04:15:00Z', now)).toBe('1 February 2027')
})

test('day and time together name each day once', () => {
  const start = '2027-02-14T04:15:00Z'
  expect(formatWhen(start, '2027-02-14T07:15:00Z')).toBe('14 February 2027, 10:00 to 13:00')
  expect(formatWhen(start, '2027-02-15T07:15:00Z')).toBe(
    '14 February 2027, 10:00 to 15 February 2027, 13:00',
  )
  expect(nepalTime('2027-02-14T20:00:00Z')).toBe('2027-02-15T01:45:00+05:45')
})
