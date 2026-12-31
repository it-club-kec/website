import { expect, test } from 'vitest'
import { countCommits } from './commits'
import { connectSchema, pointsSchema } from './schema'

const event = { startsAt: '2030-01-12T00:00:00Z', endsAt: '2030-01-13T00:00:00Z' }
const at = (time: string) => ({ received_at: `2030-01-12T${time}Z` })

test('counts commits and pushes of the event, and not a test before it', () => {
  const rows = [
    { received_at: '2030-01-11T10:00:00Z' },
    at('08:10:00'),
    at('08:10:00'),
    at('09:50:00'),
  ]
  const now = Date.parse('2030-01-12T10:00:00Z')
  const { hours, ...rest } = countCommits(rows, event, now)
  expect(rest).toEqual({ commits: 3, pushes: 2, lastAt: '2030-01-12T09:50:00.000Z' })
  expect(hours).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 2, 1])
})

test('after the event the bars show its last hours, and a test alone still counts as a message', () => {
  const later = Date.parse('2030-02-01T00:00:00Z')
  expect(countCommits([at('23:30:00')], event, later).hours.at(-1)).toBe(1)
  const before = [{ received_at: '2030-01-11T10:00:00Z' }]
  expect(countCommits(before, event, later)).toMatchObject({
    commits: 0,
    lastAt: '2030-01-11T10:00:00.000Z',
  })
  expect(countCommits([], event, later).lastAt).toBeNull()
})

test('takes a repository in every way people write it', () => {
  const name = (repository: string) =>
    connectSchema.safeParse({ team: 1, repository }).data?.repository
  for (const typed of [
    'made-up/bus.tracker',
    ' https://github.com/made-up/bus.tracker ',
    'https://github.com/made-up/bus.tracker.git',
    'github.com/made-up/bus.tracker/tree/main/src',
    'git@github.com:made-up/bus.tracker.git',
    'https://www.github.com/made-up/bus.tracker/?tab=readme#top',
  ]) {
    expect(name(typed), typed).toBe('made-up/bus.tracker')
  }
  for (const typed of [
    '',
    'made-up',
    'https://gitlab.com/made-up/x',
    'https://example.org/a/b',
    'a b/c',
  ]) {
    expect(name(typed), typed).toBeUndefined()
  }
})

test('points: taking away makes them negative, and nothing is not a number of points', () => {
  const typed = {
    requestId: '6f0c5c0e-6b1f-4c53-9a77-3f4f0f0e8a11',
    team: 1,
    way: 'give',
    points: '25',
    reason: ' Best   demo ',
    again: false,
  } as const
  expect(pointsSchema.parse(typed)).toMatchObject({ points: 25, reason: 'Best demo' })
  expect(pointsSchema.parse({ ...typed, way: 'take' }).points).toBe(-25)
  for (const points of ['0', '-5', '1.5', '10001', undefined]) {
    expect(pointsSchema.safeParse({ ...typed, points }).success, String(points)).toBe(false)
  }
  expect(pointsSchema.safeParse({ ...typed, reason: '  ' }).success).toBe(false)
})
