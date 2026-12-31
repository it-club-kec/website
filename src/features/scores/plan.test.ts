import { expect, test } from 'vitest'
import { festivalInFront, missingInArena, missingInFestival, type PlannedEvent } from './plan'

const now = Date.parse('2030-01-10T06:00:00Z')
const event = (more: Partial<PlannedEvent> = {}): PlannedEvent => ({
  id: 1,
  title: 'Made up',
  isPublished: true,
  startsAt: '2030-01-12T04:00:00Z',
  endsAt: '2030-01-12T10:00:00Z',
  way: 'form',
  closedByHand: false,
  closesAt: null,
  teams: 4,
  challenges: [],
  repositories: { missing: 0, silent: 0 },
  matches: { total: 3, withoutTime: 0 },
  ...more,
})
const challenge = (title: string, more = {}) => ({
  title,
  isPublished: true,
  opensAt: '2030-01-12T04:00:00Z',
  closesAt: '2030-01-12T10:00:00Z',
  hasFlag: true,
  ...more,
})
const texts = (...args: Parameters<typeof missingInArena>) =>
  missingInArena(...args).map(({ text }) => text)
const at = { now, hearsGitHub: true, opensAt: '2030-01-12T04:00:00Z' }

test('a finished plan has nothing missing', () => {
  expect(texts('ctf', event({ challenges: [challenge('One')] }), at)).toEqual([])
  expect(texts('games', event(), at)).toEqual([])
  expect(texts('hackathon', event(), at)).toEqual([])
})

test('an event before its festival is a mistake', () => {
  const late = { ...at, opensAt: '2030-01-12T04:01:00Z' }
  expect(texts('games', event(), late)).toEqual([
    expect.stringContaining('It starts before the festival does'),
  ])
})

test('names the challenges that are not ready', () => {
  const challenges = [
    challenge('No flag', { hasFlag: false }),
    challenge('Draft', { isPublished: false }),
    challenge('Early', { opensAt: '2030-01-12T03:59:00Z' }),
    challenge('Late', { closesAt: '2030-01-12T10:01:00Z' }),
  ]
  expect(texts('ctf', event({ challenges }), at)).toEqual([
    '1 challenge has no flag: No flag',
    '1 challenge is a draft: Draft',
    '1 challenge opens before the CTF starts: Early',
    '1 challenge closes after the CTF: Late',
  ])
  const many = ['a', 'b', 'c', 'd', 'e'].map((title) => challenge(title, { hasFlag: false }))
  expect(texts('ctf', event({ challenges: many }), at)).toEqual([
    '5 challenges have no flag: a, b, c and 2 more',
  ])
  expect(texts('ctf', event(), at)).toEqual(['There is no challenge yet.'])
})

test('says why no team can come, and stops asking for teams once it runs', () => {
  expect(texts('games', event({ way: 'none' }), at)).toEqual([
    'Teams cannot register. Choose "A form on our website" for sign-up.',
  ])
  expect(texts('games', event({ teams: 0 }), at)).toEqual(['No team has registered yet.'])
  expect(texts('games', event({ teams: 0, closesAt: '2030-01-10T05:00:00Z' }), at)).toEqual([
    'Sign-up is closed and there is no team.',
  ])
  const running = { ...at, now: Date.parse('2030-01-12T05:00:00Z') }
  expect(texts('games', event({ teams: 0, way: 'none' }), running)).toEqual([])
})

test('a hackathon needs repositories that send messages', () => {
  const repositories = { missing: 2, silent: 1 }
  expect(texts('hackathon', event({ repositories }), { ...at, hearsGitHub: false })).toEqual([
    'The website cannot receive messages from GitHub yet. Ask the person who looks after the website.',
    '2 teams without a repository.',
    '1 repository without a message from GitHub.',
  ])
})

test('nothing is missing from an event that is over', () => {
  const later = { ...at, now: Date.parse('2030-01-13T00:00:00Z'), hearsGitHub: false }
  expect(texts('ctf', event({ isPublished: false }), later)).toEqual([])
})

test('a draft festival and closed sign-up show on top', () => {
  const none = { ctf: null, hackathon: null, games: null }
  const festival = { ...event(), arenas: none }
  expect(
    missingInFestival({ ...festival, isPublished: false }, { registrationOn: false }),
  ).toHaveLength(2)
  expect(
    missingInFestival({ ...festival, isPublished: true }, { registrationOn: true }),
  ).toHaveLength(0)
})

test('the festival that runs stays in front for a week, then the next one comes', () => {
  const fest = (name: string, day: string, hasArenas = true) => ({
    name,
    startsAt: `${day}T00:00:00Z`,
    endsAt: `${day}T20:00:00Z`,
    hasArenas,
  })
  const all = [
    fest('next', '2031-01-01'),
    fest('this', '2030-01-08'),
    fest('open day', '2030-01-11', false),
    fest('old', '2029-01-01'),
  ]
  expect(festivalInFront(all, now)?.name).toBe('this')
  expect(festivalInFront(all, Date.parse('2030-01-16T00:00:00Z'))?.name).toBe('next')
  expect(festivalInFront(all.slice(1), Date.parse('2030-06-01T00:00:00Z'))?.name).toBe('this')
  expect(festivalInFront(all.slice(2, 3), now)?.name).toBe('open day')
  expect(festivalInFront([], now)).toBeUndefined()
})
