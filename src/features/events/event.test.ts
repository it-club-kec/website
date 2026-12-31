import { expect, test } from 'vitest'
import {
  eventDescription,
  eventTitle,
  registrationChanges,
  registrationState,
  type Registration,
} from './event'
import { drawnCover } from '@/lib/picture'

const at = (text: string) => Date.parse(`2027-02-${text}:00+05:45`)
const event = (changes: Partial<Registration> = {}) => ({
  startsAt: '2027-02-14T10:00:00+05:45',
  endsAt: '2027-02-14T13:00:00+05:45',
  registration: {
    way: 'form' as const,
    googleFormUrl: null,
    opensAt: '2027-02-01T09:00:00+05:45',
    closesAt: '2027-02-12T17:00:00+05:45',
    closedByHand: false,
    seatLimit: 40,
    seatsTaken: 28,
    waitingList: true,
    ...changes,
  },
})

test.each([
  ['01T08:59', 'opens-later'],
  ['01T09:00', 'open'],
  ['11T16:59', 'open'],
  ['11T17:00', 'closes-soon'],
  ['12T16:59', 'closes-soon'],
  ['12T17:00', 'closed'],
  ['14T12:59', 'closed'],
  ['14T13:00', 'over'],
])('at %s it is %s', (moment, state) => expect(registrationState(event(), at(moment))).toBe(state))

test('full, closed by hand and no sign-up win over the clock', () => {
  const now = at('05T10:00')
  expect(registrationState(event({ seatsTaken: 40 }), now)).toBe('full')
  expect(registrationState(event({ closedByHand: true, seatsTaken: 40 }), now)).toBe('closed')
  expect(registrationState(event({ way: 'none' }), now)).toBe('none')
})

test('without a deadline it closes when the event starts', () => {
  expect(registrationState(event({ closesAt: null }), at('14T09:59'))).toBe('closes-soon')
  expect(registrationState(event({ closesAt: null }), at('14T10:00'))).toBe('closed')
})

test('it closes when the event starts, also with a later closing time', () => {
  const late = event({ closesAt: '2027-02-14T12:00:00+05:45' })
  expect(registrationState(late, at('14T09:59'))).toBe('closes-soon')
  expect(registrationState(late, at('14T10:00'))).toBe('closed')
})

test('names every moment at which the state changes, to the millisecond', () => {
  const one = event()
  const states = registrationChanges(one).map((moment) => [
    registrationState(one, moment - 1),
    registrationState(one, moment),
  ])
  expect(states).toEqual([
    ['opens-later', 'open'],
    ['open', 'closes-soon'],
    ['closes-soon', 'closed'],
    ['closed', 'over'],
  ])
})

test('two events with one name have different titles, and a cancelled one says so', () => {
  const words = {
    ...event(),
    slug: 'games-day',
    title: 'Games day',
    kind: 'games' as const,
    summary: 'Three games.',
    place: '',
    cover: drawnCover(null),
  }
  expect(eventTitle(words)).toBe('Games day, 14 February 2027')
  expect(eventDescription({ ...words, cancelled: { reason: 'Rain' } })).toBe(
    'Cancelled. Three games. Games of KEC IT Club on 14 February 2027.',
  )
})
