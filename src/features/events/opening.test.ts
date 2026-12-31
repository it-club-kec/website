import { expect, test } from 'vitest'
import { registrationState } from './event'
import { openTimes } from './opening'

const ctf = {
  starts_at: '2026-12-24T04:15:00Z',
  ends_at: '2026-12-26T04:15:00Z',
  closes_at: null,
  held_until: null,
}
const opens = '2026-12-31T06:15:00Z'

test('an event that need not wait keeps its times', () => {
  expect(openTimes(ctf)).toEqual({
    startsAt: ctf.starts_at,
    endsAt: ctf.ends_at,
    closesAt: null,
  })
})

test('an event waits for its festival, and is neither on nor over before it', () => {
  const times = openTimes({ ...ctf, held_until: opens })
  expect(times).toMatchObject({ startsAt: opens, isHeld: true, closesAt: ctf.starts_at })
  expect(Date.parse(times.endsAt)).toBe(Date.parse('2027-01-02T06:15:00Z'))
  const late = { ...ctf, ends_at: '2027-01-05T00:00:00Z', held_until: opens }
  expect(openTimes(late).endsAt).toBe(late.ends_at)
})

test('sign-up ends when the database ends it, not at the later start', () => {
  const { startsAt, endsAt, closesAt } = openTimes({ ...ctf, held_until: opens })
  const registration = {
    ...{ way: 'form' as const, googleFormUrl: null, opensAt: null, closesAt },
    ...{ closedByHand: false, seatLimit: null, seatsTaken: 0, waitingList: false },
  }
  const event = { startsAt, endsAt, registration }
  expect(registrationState(event, Date.parse('2026-12-23T04:15:00Z'))).toBe('closes-soon')
  expect(registrationState(event, Date.parse('2026-12-30T04:15:00Z'))).toBe('closed')
})

test('without a date the event says so', () => {
  expect(openTimes({ ...ctf, held_until: 'infinity' })).toMatchObject({ hasNoDate: true })
})
