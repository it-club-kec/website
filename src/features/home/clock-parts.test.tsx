import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { EventSummary } from '@/features/events/event'
import { drawnCover } from '@/lib/picture'
import { EmptySection } from '@/components/cards/empty-section'
import { ComingUp, StripNow } from './clock-parts'

const at = (time: string) => `2027-02-14T${time}+05:45`
const event: EventSummary = {
  slug: 'web',
  title: 'Web day',
  kind: 'workshop',
  summary: '',
  place: 'Lab',
  startsAt: at('10:00:30'),
  endsAt: at('10:05:10'),
  cover: drawnCover(null),
  registration: {
    way: 'form',
    googleFormUrl: null,
    opensAt: at('09:58:20'),
    closesAt: at('09:59:40'),
    closedByHand: false,
    seatLimit: null,
    seatsTaken: 0,
    waitingList: false,
  },
}
const start = Date.parse(at('09:57:55'))
const message = {
  label: 'News',
  text: 'Photos are up.',
  button: null,
  startsAt: at('10:06:15'),
  endsAt: at('10:07:25'),
}

/** Moves one second at a time and tells the seconds at which the words of the page changed. */
function changes(seconds: number, read: () => string) {
  const seen: [string, string][] = []
  let last = read()
  for (let second = 1; second <= seconds; second++) {
    act(() => vi.advanceTimersByTime(1000))
    const words = read()
    if (words !== last)
      seen.push([new Date(Date.now() + 345 * 60_000).toISOString().slice(11, 19), words])
    last = words
  }
  return seen
}

beforeEach(() => void vi.useFakeTimers({ now: start }))
afterEach(() => void vi.useRealTimers())

test('the strip changes at the exact second', () => {
  const { container } = render(
    <StripNow
      builtAt={start}
      events={[event]}
      strip={{ message, emptyText: 'Nothing is planned.' }}
      settings={{ discordUrl: 'https://discord.gg/example', registrationOn: true }}
    />,
  )
  const seen = changes(600, () => container.textContent ?? '')
  expect(seen.map(([time]) => time)).toEqual([
    '09:58:20',
    '09:59:40',
    '10:00:30',
    '10:05:10',
    '10:06:15',
    '10:07:25',
  ])
})

test('an event leaves "Coming up" at the second it ends', () => {
  render(
    <ComingUp
      builtAt={start}
      events={[event]}
      empty={<EmptySection kind="events" href="https://discord.gg/example" />}
    />,
  )
  const isThere = () =>
    screen.queryAllByRole('link', { name: 'Web day' }).length ? 'there' : 'over'
  expect(isThere()).toBe('there')
  expect(changes(600, isThere)).toEqual([['10:05:10', 'over']])
})
