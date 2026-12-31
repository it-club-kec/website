import { describe, expect, test } from 'vitest'
import type { ArenaEvent } from './arena'
import { countOf, dristiNamed, editionOf, editionsHeld, standard } from './edition'

const hour = 3_600_000
const starts = Date.parse('2030-03-01T04:15:00Z')
const at = (hours: number) => new Date(starts + hours * hour).toISOString()

const part = (
  arena: ArenaEvent['arena'],
  { from = 0, opens = null as number | null, closes = null as number | null, set = {} } = {},
) => ({
  ...{ arena, startsAt: at(from), endsAt: at(from + 8) },
  registration: {
    ...{ way: 'form' as const, googleFormUrl: null, seatLimit: null, seatsTaken: 0 },
    opensAt: opens === null ? null : at(opens),
    closesAt: closes === null ? null : at(closes),
    ...{ closedByHand: false, waitingList: false, ...set },
  },
})
const festival = (...arenas: ReturnType<typeof part>[]) => ({
  ...{ startsAt: at(0), endsAt: at(57), arenas },
})
const now = (hours: number) => starts + hours * hour

describe('the name', () => {
  test('is Dristi and the edition, or Dristi alone', () => {
    expect([dristiNamed('4.0'), dristiNamed('2027 Winter'), dristiNamed('')]).toEqual([
      'Dristi 4.0',
      'Dristi 2027 Winter',
      'Dristi',
    ])
  })

  test('comes from the title of the festival until somebody sets it', () => {
    const from = (title: string) => editionOf({ title, settings: null })
    expect(
      ['Dristi 5.0', 'Dristi 12', 'dristi  5.1 ', 'Dristi', 'Open day 2027'].map(from),
    ).toEqual(['5.0', '12', '5.1', '', ''])
    expect(editionOf({ title: 'Dristi 5.0', settings: { edition: '5' } })).toBe('5')
  })
})

describe('what the countdown counts to', () => {
  const both = festival(
    part('hackathon', { opens: -90, closes: -40 }),
    part('ctf', { opens: -90, closes: -20, from: 24 }),
  )
  test.each([
    [-100, 'Registration opens in', -90],
    [-60, 'Hackathon registration closes in', -40],
    [-30, 'Registration closes in', -20],
    [-10, 'Dristi starts in', 0],
  ])('by itself, %i hours from the start: %s', (hours, words, to) => {
    expect(countOf(standard, both, now(hours))).toEqual({ words, to: now(to) })
  })

  test('two events that close together are one moment', () => {
    const same = festival(part('hackathon', { closes: -5 }), part('games', { closes: -5 }))
    expect(countOf(standard, same, now(-9))).toMatchObject({ words: 'Registration closes in' })
  })

  test('names the event while another one stays open, also one without a closing time', () => {
    const ctfStays = festival(part('hackathon', { closes: -24 }), part('ctf', { from: 24 }))
    expect(countOf(standard, ctfStays, now(-30))).toEqual({
      ...{ to: now(-24), words: 'Hackathon registration closes in' },
    })
    expect(countOf(standard, ctfStays, now(-20))).toMatchObject({ words: 'Dristi starts in' })
    const ctfOpens = festival(part('hackathon', { closes: -24 }), part('ctf', { opens: -24 }))
    expect(countOf(standard, ctfOpens, now(-30))).toMatchObject({
      words: 'Hackathon registration closes in',
    })
  })

  test('a full, closed or missing registration is not counted to', () => {
    const none = festival(
      part('hackathon', { closes: -5, set: { closedByHand: true } }),
      part('ctf', { closes: -4, set: { seatLimit: 2, seatsTaken: 2 } }),
      part('games', { closes: -3, set: { way: 'none' } }),
    )
    expect(countOf(standard, none, now(-9))).toMatchObject({ words: 'Dristi starts in' })
  })

  test('at the start it says so, and after the end nothing', () => {
    expect(countOf(standard, both, now(0))).toEqual({ after: 'Dristi is on' })
    expect(countOf(standard, both, now(30))).toEqual({ after: 'Dristi is on' })
    expect(countOf(standard, both, now(57))).toBeNull()
  })

  test('a chosen time has its own words, before and during the festival', () => {
    const own = { ...standard, to: at(30), words: 'Winners in', after: 'We have winners' }
    expect(countOf(own, both, now(-60))).toEqual({ words: 'Winners in', to: now(30) })
    expect(countOf(own, both, now(29))).toEqual({ words: 'Winners in', to: now(30) })
    expect(countOf(own, both, now(30))).toEqual({ after: 'We have winners' })
    expect(countOf(own, both, now(57))).toBeNull()
  })

  test('switched off there is none', () => {
    expect(countOf({ ...standard, isOn: false }, both, now(-60))).toBeNull()
  })
})

test.each([
  ['nothing is known', [], 0],
  ['no edition is set', [{ edition: '', hasStarted: false }], 0],
  ['the first one is planned', [{ edition: '1.0', hasStarted: false }], 0],
  ['the fourth one is planned', [{ edition: '4.0', hasStarted: false }], 3],
  ['the fourth one is on or over', [{ edition: '4.0', hasStarted: true }], 4],
  [
    'the fourth one is over and the fifth is planned',
    [
      { edition: '5.0', hasStarted: false },
      { edition: '4.0', hasStarted: true },
    ],
    4,
  ],
])('counts the editions when %s', (_, known, held) => {
  expect(editionsHeld(known)).toBe(held)
})
