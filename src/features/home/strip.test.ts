import { describe, expect, test } from 'vitest'
import type { EventSummary, Registration } from '@/features/events/event'
import { drawnCover } from '@/lib/picture'
import { stripAt, type StripFacts } from './strip'

const at = (text: string) => Date.parse(`${text}+05:45`)
const time = (text: string) => new Date(at(text)).toISOString()

const noSignUp: Registration = {
  way: 'none',
  googleFormUrl: null,
  opensAt: null,
  closesAt: null,
  closedByHand: false,
  seatLimit: null,
  seatsTaken: 0,
  waitingList: false,
}
const event = (registration: Partial<Registration> = {}): EventSummary => ({
  slug: 'web',
  title: 'Web day',
  kind: 'workshop',
  summary: '',
  place: 'Lab',
  startsAt: time('2027-02-14T10:00:00'),
  endsAt: time('2027-02-14T13:00:00'),
  cover: drawnCover(null),
  registration: { ...noSignUp, ...registration },
})
const facts = (change: Partial<StripFacts> = {}): StripFacts => ({
  strip: { message: null, emptyText: 'Nothing is planned.' },
  events: [event()],
  settings: { discordUrl: 'https://discord.gg/example', registrationOn: true },
  ...change,
})
const message = {
  label: 'News',
  text: 'Photos are up.',
  button: null,
  startsAt: time('2027-02-01T09:00:00'),
  endsAt: time('2027-02-10T09:00:00'),
}
const signUp = event({
  way: 'form',
  opensAt: time('2027-02-01T09:00:00'),
  closesAt: time('2027-02-12T17:00:00'),
  seatLimit: 40,
  seatsTaken: 39,
})

describe('what the strip on Home says', () => {
  test('our own message comes first, but only between its two times', () => {
    const withMessage = facts({ strip: { message, emptyText: '' } })
    expect(stripAt(at('2027-02-05T10:00:00'), withMessage)).toMatchObject({
      text: 'Photos are up.',
    })
    expect(stripAt(at('2027-02-01T08:59:00'), withMessage)).toMatchObject({ label: 'Next' })
    expect(stripAt(at('2027-02-10T09:00:00'), withMessage)).toMatchObject({ label: 'Next' })
  })

  test('the next event, then that it is on, then that nothing is planned', () => {
    expect(stripAt(at('2027-02-14T09:59:00'), facts())).toMatchObject({
      text: 'Web day starts on 14 February, 10:00.',
      link: { href: '/events/web' },
    })
    expect(stripAt(at('2027-02-14T10:00:00'), facts())).toMatchObject({ label: 'Live' })
    expect(stripAt(at('2027-02-14T13:00:00'), facts())).toMatchObject({
      text: 'Nothing is planned.',
      link: { href: 'https://discord.gg/example' },
    })
  })

  test('sign-up counts down to its end', () => {
    const open = facts({ events: [signUp] })
    expect(stripAt(at('2027-02-01T08:59:00'), open)).toMatchObject({ label: 'Next' })
    expect(stripAt(at('2027-02-09T18:00:00'), open)).toMatchObject({
      label: 'Closes in 3 days',
      text: 'Registration for Web day is open. 1 seat left.',
    })
    expect(stripAt(at('2027-02-12T10:00:00'), open)).toMatchObject({ label: 'Closes soon' })
    expect(stripAt(at('2027-02-12T17:00:00'), open)).toMatchObject({ label: 'Next' })
  })

  test('sign-up that is full or switched off is never offered', () => {
    const now = at('2027-02-09T18:00:00')
    const full = event({ ...signUp.registration, seatsTaken: 40 })
    const off = { discordUrl: '', registrationOn: false }
    expect(stripAt(now, facts({ events: [full] }))).toMatchObject({ label: 'Next' })
    expect(stripAt(now, facts({ events: [signUp], settings: off }))).toMatchObject({
      label: 'Next',
    })
  })
})
