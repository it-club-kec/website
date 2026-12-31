import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { registrationState } from '@/features/events/event'
import { daysSince, readable, shiftDays } from '../replay/answers.mjs'

const saved = JSON.parse(readFileSync('tests/replay/answers.json', 'utf8'))
const seeded = Date.parse(saved.seededAt)
const hour = 60 * 60 * 1000

test('moments and days move by whole days, words stay', () => {
  const answer = [
    {
      starts_at: '2026-12-30T04:15:00+00:00',
      updated_at: '2026-12-30T04:15:00.123456+00:00',
      held_on: '2026-12-31',
      slug: '26-27',
      title: 'On 2026-12-31 we meet',
      count: 3,
      closes_at: null,
    },
  ]
  expect(shiftDays(answer, 2)).toEqual([
    {
      ...answer[0],
      starts_at: '2027-01-01T04:15:00+00:00',
      updated_at: '2027-01-01T04:15:00.123456+00:00',
      held_on: '2027-01-02',
    },
  ])
})

test('days are counted from the start of the hour of the seed', () => {
  const at = '2026-12-24T10:40:00+00:00'
  expect(daysSince(at, Date.parse('2026-12-25T09:59:59Z'))).toBe(0)
  expect(daysSince(at, Date.parse('2026-12-25T10:00:00Z'))).toBe(1)
})

test('addresses are kept as readable text', () => {
  expect(readable('/rest/v1/events?select=slug%2Ctitle')).toBe('/rest/v1/events?select=slug,title')
  expect(readable('/broken%')).toBe('/broken%')
})

test('at any hour of any day the saved events show the same states', () => {
  type Row = Record<'slug' | 'registration' | 'starts_at' | 'ends_at', string> &
    Record<'opens_at' | 'closes_at', string | null> & {
      closed_by_hand: boolean
      seat_limit: number | null
      waiting_list: boolean
      seats: { taken: number; google_count: number | null }
    }
  const list = saved.answers.find(
    ({ path }: { path: string }) => path.includes('/events?') && path.endsWith('limit=200'),
  )
  const states = (now: number) =>
    Object.fromEntries(
      (shiftDays(list.answer, daysSince(saved.seededAt, now)) as Row[]).map((row) => [
        row.slug,
        registrationState(
          {
            startsAt: row.starts_at,
            endsAt: row.ends_at,
            registration: {
              way: row.registration as 'form',
              googleFormUrl: null,
              opensAt: row.opens_at,
              closesAt: row.closes_at,
              closedByHand: row.closed_by_hand,
              seatLimit: row.seat_limit,
              seatsTaken: row.seats.google_count ?? row.seats.taken,
              waitingList: row.waiting_list,
            },
          },
          now,
        ),
      ]),
    )
  for (let hours = 0; hours < 72; hours++) {
    expect(states(seeded + (400 * 24 + hours) * hour), `hour ${hours}`).toMatchObject({
      'open-workshop': 'open',
      'first-website': 'open',
      'winter-hackathon': 'open',
      'test-ctf': 'closes-soon',
      'dristi-games': 'closes-soon',
      'later-talk': 'opens-later',
      'design-with-figma': 'full',
      'laptop-clinic': 'full',
      'project-demonstration': 'closed',
      'games-day': 'none',
      'talk-night': 'over',
    })
  }
})
