import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import type { EventSummary } from './event'
import { EventsView } from './events-view'

const madeAt = Date.parse('2027-02-01T10:00:00+05:45')
const event = (slug: string, change: Partial<EventSummary> = {}): EventSummary => ({
  slug,
  title: `Made-up ${slug}`,
  summary: 'Nobody can go there.',
  kind: 'workshop',
  place: 'Computer lab',
  startsAt: '2027-02-14T10:00:00+05:45',
  endsAt: '2027-02-14T13:00:00+05:45',
  cover: { src: '/art/covers/workshop.svg', width: 1200, height: 675, alt: '' },
  registration: {
    way: 'none',
    googleFormUrl: null,
    opensAt: null,
    closesAt: null,
    closedByHand: false,
    seatLimit: null,
    seatsTaken: 0,
    waitingList: false,
  },
  ...change,
})
const view = (events: EventSummary[]) =>
  render(
    <EventsView
      events={events}
      madeAt={madeAt}
      nothingPlanned="Nothing planned"
      nothingOfThisKind="Nothing like this"
    />,
  )

afterEach(() => void vi.useRealTimers())

test('without any event it says so and still shows the calendar', () => {
  vi.useFakeTimers({ now: madeAt })
  view([])
  screen.getByText('Nothing planned')
  expect(screen.queryByText('Past events')).toBeNull()
  screen.getByText('February 2027')
})

test('a filter without events has its own words', async () => {
  vi.useFakeTimers({ now: madeAt, shouldAdvanceTime: true })
  view([event('workshop')])
  await userEvent.click(screen.getByRole('button', { name: 'Talks' }))
  screen.getByText('Nothing like this')
  expect(screen.getByRole('status').textContent).toBe('0 coming up, 0 past')
  await userEvent.click(screen.getByRole('button', { name: 'Past' }))
  screen.getByText('Nothing like this')
})

test('a filter shows and counts every past event of its kind, and all together show three', async () => {
  vi.useFakeTimers({ now: madeAt, shouldAdvanceTime: true })
  const old = { startsAt: '2026-01-10T10:00:00+05:45', endsAt: '2026-01-10T11:00:00+05:45' }
  view(['a', 'b', 'c', 'd', 'e'].map((slug) => event(slug, old)))
  const shown = () =>
    new Set(screen.getAllByRole('link', { name: /^Made-up/ }).map((a) => a.textContent)).size
  expect(shown()).toBe(3)
  await userEvent.click(screen.getByRole('button', { name: 'Workshops' }))
  expect(screen.getByRole('status').textContent).toBe('0 coming up, 5 past')
  expect(shown()).toBe(5)
  await userEvent.click(screen.getByRole('button', { name: 'Past' }))
  expect(screen.getByRole('status').textContent).toBe('5 past')
})

test('a day with two events offers both, and today keeps its mark', () => {
  vi.useFakeTimers({ now: Date.parse('2027-02-14T08:00:00+05:45') })
  view([
    event('evening', {
      startsAt: '2027-02-14T17:00:00+05:45',
      endsAt: '2027-02-14T19:00:00+05:45',
    }),
    event('morning'),
    event('later', { startsAt: '2027-02-20T10:00:00+05:45', endsAt: '2027-02-20T11:00:00+05:45' }),
  ])
  const calendar = within(screen.getByRole('region', { name: 'Calendar' }))
  const addresses = calendar
    .getAllByRole('link', { hidden: true })
    .map((a) => a.getAttribute('href'))
  expect(addresses).toEqual(['/events/morning', '/events/evening', '/events/later'])
  const today = calendar.getByText('14').closest('td')
  expect(today?.getAttribute('aria-current')).toBe('date')
  expect(today?.querySelector('.border-strong')).toBeTruthy()
})

test('an event that began stays the next one until it ends', () => {
  vi.useFakeTimers({ now: Date.parse('2027-02-14T09:59:59.999+05:45') })
  view([
    event('workshop'),
    event('later', { startsAt: '2027-02-15T10:00:00+05:45', endsAt: '2027-02-15T11:00:00+05:45' }),
  ])
  const band = () => within(screen.getByRole('region', { name: /^Made-up/ }))
  band().getByText('Next')
  act(() => vi.advanceTimersByTime(1))
  band().getByText('On now')
  for (let minute = 0; minute < 180; minute++) act(() => vi.advanceTimersByTime(60_000))
  expect(band().getByRole('heading').textContent).toBe('Made-up later')
  screen.getByText('Past events')
})
