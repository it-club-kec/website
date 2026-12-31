import { expect, test } from 'vitest'
import { eventsOn, monthDays, monthName, moveMonth } from './month'

test('a month has six weeks that start on Sunday, like in the design', () => {
  const days = monthDays('2027-01')
  expect(days).toHaveLength(42)
  expect(days[0]).toBe('2026-12-27')
  expect(days[5]).toBe('2027-01-01')
  expect(days[41]).toBe('2027-02-06')
})

test('a month that starts on Sunday begins with its own first day', () => {
  expect(monthDays('2026-02')[0]).toBe('2026-02-01')
  expect(monthDays('2028-02')).toContain('2028-02-29')
})

test('goes over the end of a year', () => {
  expect(moveMonth('2026-12', 1)).toBe('2027-01')
  expect(moveMonth('2027-01', -1)).toBe('2026-12')
  expect(monthName('2027-01')).toBe('January 2027')
})

test('an event is on each of its days in Nepal, and not on the one that starts as it ends', () => {
  const late = { startsAt: '2027-01-24T20:00:00+05:45', endsAt: '2027-01-26T00:00:00+05:45' }
  expect(eventsOn([late], '2027-01-23')).toEqual([])
  expect(eventsOn([late], '2027-01-24')).toEqual([late])
  expect(eventsOn([late], '2027-01-25')).toEqual([late])
  expect(eventsOn([late], '2027-01-26')).toEqual([])
})

test('two events on one day come in the order they start', () => {
  const morning = { startsAt: '2027-01-24T09:00:00+05:45', endsAt: '2027-01-24T11:00:00+05:45' }
  const evening = { startsAt: '2027-01-24T17:00:00+05:45', endsAt: '2027-01-24T19:00:00+05:45' }
  expect(eventsOn([evening, morning], '2027-01-24')).toEqual([morning, evening])
})
