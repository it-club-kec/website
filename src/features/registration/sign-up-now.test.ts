import { describe, expect, test } from 'vitest'
import type { Registration } from '@/features/events/event'
import { ordinal, signUpNow } from './sign-up-now'

const at = (text: string) => Date.parse(`2027-02-${text}:00+05:45`)
const event = (registration: Partial<Registration> = {}) => ({
  startsAt: '2027-02-14T10:00:00+05:45',
  endsAt: '2027-02-14T13:00:00+05:45',
  registration: {
    way: 'form' as const,
    googleFormUrl: null,
    opensAt: '2027-02-01T10:00:00+05:45',
    closesAt: '2027-02-12T17:00:00+05:45',
    closedByHand: false,
    seatLimit: 40,
    seatsTaken: 28,
    waitingList: true,
    ...registration,
  },
})
const open = at('05T12:00')

describe('what the sign-up says', () => {
  test('when it is cancelled, with the reason, until its day is over', () => {
    const cancelled = { ...event(), cancelled: { reason: 'The hall is flooded.' } }
    expect(signUpNow(cancelled, open)).toMatchObject({
      state: 'closed',
      title: 'This event is cancelled',
      message: 'The hall is flooded.',
      canSend: false,
    })
    expect(signUpNow(cancelled, at('15T12:00')).state).toBe('over')
  })

  test('before it opens', () => {
    const { state, title, canSend } = signUpNow(event(), Date.parse('2027-01-20T00:00:00Z'))
    expect([state, title, canSend]).toEqual(['opens-later', 'Opens 1 February, 10:00', false])
    expect(signUpNow(event(), at('01T09:59')).title).toBe('Opens today, 10:00')
  })

  test('while it is open, with and without a number of seats', () => {
    expect(signUpNow(event(), open)).toMatchObject({
      state: 'open',
      title: 'Closes 12 February, 17:00',
      message: 'Or when all 40 seats are taken.',
      canSend: true,
    })
    expect(signUpNow(event({ seatLimit: null }), open).message).toBe(
      'After that the form closes by itself.',
    )
    // Google keeps its form open. Only the way to it goes.
    expect(signUpNow(event({ seatLimit: null, way: 'google' }), open).message).toBe(
      'After that the link to the form is gone.',
    )
  })

  test('an event without a closing time closes when it starts', () => {
    expect(signUpNow(event({ closesAt: null }), open).title).toBe('Closes 14 February, 10:00')
  })

  test('on the last day it counts down', () => {
    const left = (time: string) => signUpNow(event(), at(time)).label
    expect(left('11T17:00')).toBe('24 hours left')
    expect(left('12T14:00')).toBe('3 hours left')
    expect(left('12T15:30')).toBe('1 hour left')
    expect(left('12T16:15')).toBe('45 minutes left')
    expect(left('12T16:59')).toBe('1 minute left')
    expect(signUpNow(event(), at('11T18:00')).title).toBe('Closes tomorrow, 17:00')
    expect(signUpNow(event(), at('12T14:00')).title).toBe('Closes today, 17:00')
  })

  test('full with a waiting list still takes people, without one it does not', () => {
    const full = { seatsTaken: 40 }
    expect(signUpNow(event(full), open)).toMatchObject({
      state: 'full',
      title: 'All 40 seats are taken',
      canSend: true,
    })
    expect(signUpNow(event({ ...full, waitingList: false }), open).canSend).toBe(false)
    expect(signUpNow(event({ ...full, way: 'google' }), open).canSend).toBe(false)
  })

  test('closed by the clock names the time, closed by hand cannot', () => {
    expect(signUpNow(event(), at('13T09:00')).title).toBe('Closed 12 February, 17:00')
    expect(signUpNow(event({ closedByHand: true }), open).title).toBe('Sign-up is closed')
  })

  test('over and without sign-up', () => {
    expect(signUpNow(event(), at('14T13:00')).state).toBe('over')
    expect(signUpNow(event({ way: 'none' }), open)).toMatchObject({ state: 'none', canSend: false })
  })

  test('the off switch closes what is open and changes nothing else', () => {
    const off = (now: number, registration = {}) => signUpNow(event(registration), now, false)
    expect(off(open)).toMatchObject({ state: 'closed', canSend: false })
    expect(off(open).title).toBe('Sign-up is switched off')
    expect(off(open, { seatsTaken: 40 }).canSend).toBe(false)
    expect(off(at('14T13:00')).state).toBe('over')
    expect(off(open, { way: 'none' }).state).toBe('none')
  })

  test('the answer of the database wins over an old page', () => {
    const told = (answer: 'full' | 'closed') => signUpNow(event(), open, true, answer)
    expect(told('full')).toMatchObject({ state: 'full', canSend: false })
    expect(signUpNow(event({ seatLimit: null }), open, true, 'full').title).toBe(
      'All seats are taken',
    )
    expect(told('closed')).toMatchObject({ title: 'Sign-up is closed', canSend: false })
  })
})

test('writes a place in line like people say it', () => {
  expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(ordinal)).toEqual(
    '1st 2nd 3rd 4th 11th 12th 13th 21st 22nd 101st 111th'.split(' '),
  )
})
