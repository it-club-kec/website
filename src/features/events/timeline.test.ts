import { expect, test } from 'vitest'
import { nextEvent, past, upcoming } from './timeline'

const event = (name: string, startsAt: string, endsAt: string) => ({ name, startsAt, endsAt })
const events = [
  event('later', '2027-03-01T10:00:00+05:45', '2027-03-01T12:00:00+05:45'),
  event('soon', '2027-02-14T10:00:00+05:45', '2027-02-14T13:00:00+05:45'),
  event('two days', '2027-02-13T10:00:00+05:45', '2027-02-14T18:00:00+05:45'),
  event('old', '2026-11-14T10:00:00+05:45', '2026-11-14T13:00:00+05:45'),
  event('older', '2026-10-10T10:00:00+05:45', '2026-10-10T13:00:00+05:45'),
]
const names = (list: { name: string }[]) => list.map(({ name }) => name)

test('upcoming starts with the soonest, past with the latest', () => {
  const now = Date.parse('2027-02-01T00:00:00Z')
  expect(names(upcoming(events, now))).toEqual(['two days', 'soon', 'later'])
  expect(names(past(events, now))).toEqual(['old', 'older'])
  expect(nextEvent(events, now)?.name).toBe('two days')
})

test('a running event stays upcoming until the second it ends', () => {
  const end = Date.parse('2027-02-14T13:00:00+05:45')
  expect(names(upcoming(events, end - 1))).toContain('soon')
  expect(names(upcoming(events, end))).not.toContain('soon')
  expect(names(past(events, end))[0]).toBe('soon')
})

test('nothing planned gives nothing, and the given list keeps its order', () => {
  const before = names(events)
  expect(nextEvent(events, Date.parse('2030-01-01T00:00:00Z'))).toBeUndefined()
  expect(upcoming([], 0)).toEqual([])
  expect(names(events)).toEqual(before)
})
