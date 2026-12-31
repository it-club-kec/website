import type { Route } from 'next'
import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Arena, ArenaEvent } from './arena'
import type { CtfBoard } from './board'
import { CtfLive } from './ctf-live'
import { emptyChallenges, emptyScores } from './empty-boards'
import { standard } from './edition'
import { GamesLive } from './games-live'
import { ComingHero, FestivalHero } from './festival-hero'
import { withSwitch } from './registration'

vi.mock('./actions', () => ({ enterCode: vi.fn(), forgetTeam: vi.fn() }))
const refresh = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
vi.mock('./opening', () => ({ Opening: () => null }))

const hour = 3_600_000
const starts = Date.parse('2030-03-01T04:15:00Z')
const at = (hours: number) => new Date(starts + hours * hour).toISOString()

const event = (arena: Arena, from: number, until: number): ArenaEvent => ({
  ...{
    id: 1,
    arena,
    slug: `made-up-${arena}`,
    title: `Made-up ${arena}`,
    summary: 'Come and play.',
  },
  ...{ startsAt: at(from), endsAt: at(until), teamSize: 4 },
  registration: {
    ...{ way: 'form', googleFormUrl: null, opensAt: null, closesAt: null, closedByHand: false },
    ...{ seatLimit: null, seatsTaken: 0, waitingList: false },
  },
})
const arenas = [event('hackathon', 0, 24), event('ctf', 25, 33), event('games', 49, 57)]
const festival = {
  name: 'Dristi 9.0',
  isSecret: false,
  countdown: standard,
  summary: 'Three days.',
  startsAt: at(0),
  endsAt: at(57),
}

const heading = (name: string | RegExp) => screen.queryByRole('heading', { name })
const link = (name: string) => screen.queryByRole('link', { name })
const addressOf = (name: string) => link(name)?.getAttribute('href')
/** What the eyes see. Screen readers get the date instead. */
const tiles = () =>
  [...document.querySelectorAll('[data-number]')]
    .map((number) => `${number.textContent} ${number.nextElementSibling?.textContent}`)
    .join(' ')
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
/** Hours later, without a tick for each second in between. */
const later = (ms: number) => {
  vi.setSystemTime(Date.now() + ms - 60_000)
  return wait(60_000)
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(null)),
  )
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('the festival counts down, says what is on, and then that it is over', async () => {
  vi.setSystemTime(starts - 50 * hour)
  render(
    <FestivalHero
      festival={festival}
      arenas={arenas}
      hasPlan
      discordUrl="https://discord.gg/made-up"
      madeAt={Date.now()}
    />,
  )
  await wait(0)
  expect(heading('Dristi 9.0')).toBeTruthy()
  expect(screen.getByText('Dristi starts')).toBeTruthy()
  expect(screen.getByText('1 March 2030, 10:00')).toBeTruthy()
  expect(tiles()).toBe('02 days 02 hours 00 minutes 00 seconds')
  await wait(1000)
  expect(tiles()).toBe('02 days 01 hours 59 minutes 59 seconds')
  expect(addressOf('Register a team')).toBe('/dristi/register')
  expect(addressOf('See the plan')).toBe('#plan')

  await later(50 * hour)
  expect(tiles()).toBe('')
  expect(screen.getByText('Dristi is on')).toBeTruthy()
  expect(screen.getByText('Day 1')).toBeTruthy()
  expect(screen.getByText('Hackathon is on now')).toBeTruthy()
  expect(addressOf('Watch the Hackathon')).toBe('/dristi/hackathon')

  await later(24 * hour)
  expect(screen.getByText(/^Next: CTF, /)).toBeTruthy()

  await later(80 * hour)
  expect(screen.getByText('It ended on 3 March 2030')).toBeTruthy()
  expect(screen.queryByText('Dristi is on')).toBeNull()
  expect(link('Register a team')).toBeNull()
})

test('a chosen time counts with its own words, and changes at zero by itself', async () => {
  vi.setSystemTime(starts - 5000)
  const own = { isOn: true, to: at(1), words: 'Teams meet in', after: 'Go to the main hall' }
  const show = (countdown = own) => (
    <FestivalHero
      festival={{ ...festival, countdown }}
      arenas={arenas}
      hasPlan
      discordUrl="https://discord.gg/made-up"
      madeAt={Date.now()}
    />
  )
  const { rerender } = render(show())
  await wait(0)
  expect(screen.getByText('Teams meet')).toBeTruthy()
  expect(tiles()).toBe('00 days 01 hours 00 minutes 05 seconds')
  await later(hour + 4999)
  expect(tiles()).toBe('00 days 00 hours 00 minutes 01 seconds')
  await wait(1)
  expect(tiles()).toBe('')
  expect(screen.getByText('Go to the main hall')).toBeTruthy()

  rerender(show({ ...own, isOn: false }))
  expect(screen.queryByText('Go to the main hall')).toBeNull()
})

test('a chosen time that passed before the festival does not hide the day it starts', async () => {
  vi.setSystemTime(starts - 50 * hour)
  const countdown = { ...standard, to: at(-49), words: 'Teams meet in' }
  render(
    <FestivalHero
      festival={{ ...festival, countdown }}
      arenas={arenas}
      hasPlan
      discordUrl="https://discord.gg/made-up"
      madeAt={Date.now()}
    />,
  )
  await wait(0)
  expect(screen.queryByText('It starts on 1 March 2030')).toBeNull()
  await later(hour)
  expect(screen.getByText('Dristi is on')).toBeTruthy()
  expect(screen.getByText('It starts on 1 March 2030')).toBeTruthy()
  await later(49 * hour)
  expect(screen.queryByText('It starts on 1 March 2030')).toBeNull()
})

test('without a countdown the page says the day', async () => {
  vi.setSystemTime(starts - 50 * hour)
  const off = { ...festival, countdown: { ...standard, isOn: false } }
  render(
    <FestivalHero
      festival={off}
      arenas={arenas}
      hasPlan
      discordUrl="https://discord.gg/made-up"
      madeAt={Date.now()}
    />,
  )
  await wait(0)
  expect(tiles()).toBe('')
  expect(screen.getByText('It starts on 1 March 2030')).toBeTruthy()
})

test('the seconds rest in a tab that nobody sees, and are right when somebody comes back', async () => {
  vi.setSystemTime(starts - hour)
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  render(
    <FestivalHero
      festival={festival}
      arenas={arenas}
      hasPlan
      discordUrl="https://discord.gg/made-up"
      madeAt={Date.now()}
    />,
  )
  await wait(0)
  hidden.mockReturnValue(true)
  await wait(30_000)
  expect(tiles()).toBe('00 days 01 hours 00 minutes 00 seconds')
  hidden.mockReturnValue(false)
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
  expect(tiles()).toBe('00 days 00 hours 59 minutes 30 seconds')
  hidden.mockRestore()
})

test('a clock that is behind counts from the time of the page', async () => {
  vi.setSystemTime(starts - 24 * hour)
  const madeAt = starts - 2 * hour
  render(
    <FestivalHero
      festival={festival}
      arenas={arenas}
      hasPlan
      discordUrl="https://discord.gg/made-up"
      madeAt={madeAt}
    />,
  )
  await wait(0)
  expect(tiles()).toBe('00 days 02 hours 00 minutes 00 seconds')
})

test('before the start the CTF shows when it starts, no numbers and no field for a code', async () => {
  vi.setSystemTime(starts - 50 * hour)
  const board: CtfBoard = {
    ...{ at: at(-50), event: 1, challenges: [], latest: [], lines: [] },
    teams: [{ id: 1, name: 'Early Test', points: 0, place: 1, people: 3, solved: [] }],
  }
  render(
    <CtfLive
      event={arenas[1]!}
      first={board}
      madeAt={Date.now()}
      empty={emptyScores({ arena: 'ctf', slug: 'x' })}
      locked={emptyChallenges('/events')}
    />,
  )
  await wait(0)
  expect(screen.getByText('Starts 2 March')).toBeTruthy()
  expect(heading('No scores yet')).toBeTruthy()
  expect(heading('Challenges are locked')).toBeTruthy()
  expect(screen.queryByText('team')).toBeNull()
  expect(screen.queryByText('Enter team code')).toBeNull()

  await later(50 * hour + 26 * hour)
  expect(screen.getByText('Enter team code')).toBeTruthy()
  expect(heading('No challenges are open')).toBeTruthy()
})

test('the button to register follows the off switch, and a full event says so', async () => {
  vi.setSystemTime(starts - 50 * hour)
  const [hackathon, ctf] = arenas as [ArenaEvent, ArenaEvent]
  const page = (event: ArenaEvent) => (
    <CtfLive
      event={event}
      first={null}
      madeAt={Date.now()}
      empty={emptyScores({ arena: 'ctf', slug: 'x' })}
      locked={emptyChallenges('/events')}
    />
  )
  const { rerender } = render(page(ctf))
  await wait(0)
  expect(screen.getAllByRole('link', { name: 'Register a team' })).toHaveLength(2)
  rerender(page(withSwitch(ctf, false)))
  expect(link('Register a team')).toBeNull()
  expect(screen.queryByText('All places are taken.')).toBeNull()
  const full = { ...ctf, registration: { ...ctf.registration, seatLimit: 5, seatsTaken: 5 } }
  rerender(page(full))
  expect(link('Register a team')).toBeNull()
  expect(screen.getByText('All places are taken.')).toBeTruthy()

  const off = [withSwitch(hackathon, false)]
  rerender(
    <FestivalHero
      festival={festival}
      arenas={off}
      hasPlan
      discordUrl="https://discord.gg/made-up"
      madeAt={Date.now()}
    />,
  )
  expect(link('Register a team')).toBeNull()
})

test('nothing is on while the page counts to a chosen time, whatever the dates of the events', async () => {
  vi.setSystemTime(starts + 26 * hour)
  const countdown = { ...standard, to: at(30), words: 'The door opens in' }
  const waiting = arenas.map((one) =>
    Date.parse(one.startsAt) < starts + 30 * hour
      ? { ...one, startsAt: at(30), isHeld: true as const }
      : one,
  )
  const show = () => (
    <>
      <FestivalHero
        festival={{ ...festival, countdown, startsAt: at(30) }}
        arenas={waiting}
        hasPlan
        discordUrl="https://discord.gg/made-up"
        madeAt={Date.now()}
      />
      <CtfLive
        event={waiting[1]!}
        first={board}
        madeAt={Date.now()}
        empty={emptyScores({ arena: 'ctf', slug: 'x' })}
        locked={emptyChallenges('/events/made-up' as Route)}
      />
    </>
  )
  const board = { ...{ at: at(26), event: 1, teams: [], latest: [], lines: [] }, challenges: [] }
  render(show())
  await wait(0)
  expect(screen.getByText('The door opens')).toBeTruthy()
  expect(tiles()).toBe('00 days 04 hours 00 minutes 00 seconds')
  expect(screen.queryByText(/on now|^Live$|^Day /)).toBeNull()
  expect(screen.queryByRole('link', { name: /^Watch/ })).toBeNull()
  expect(screen.getByText('Starts 2 March')).toBeTruthy()

  await later(4 * hour)
  expect(screen.getByText('Dristi is on')).toBeTruthy()
  expect(screen.getByText('CTF is on now')).toBeTruthy()
})

test('a match is not live before the games have started', async () => {
  vi.setSystemTime(starts - hour)
  const match = { id: 1, game: 'Chess', round: 1, slot: 1, team1: 'One', team2: 'Two' }
  const scores = { score1: null, score2: null, state: 'live' as const, at: null }
  render(
    <GamesLive
      event={event('games', 0, 5)}
      first={{ at: at(-1), event: 1, teams: [], matches: [{ ...match, ...scores }] }}
      madeAt={Date.now()}
      empty={emptyScores({ arena: 'games', slug: 'x' })}
      rules={null}
    />,
  )
  await wait(0)
  expect(screen.queryByText('Live')).toBeNull()
  await later(hour)
  expect(screen.getAllByText('Live').length).toBeGreaterThan(0)
})

test('without a date there is no countdown and no word about one, only what Dristi is', () => {
  const coming = { name: 'Dristi 10.0', line: '' }
  render(<ComingHero coming={coming} discordUrl="https://discord.gg/made-up" />)
  expect(heading('Dristi 10.0')).toBeTruthy()
  expect(document.querySelector('[data-count]')).toBeNull()
  expect(document.body.textContent).not.toMatch(/\?\?|\bdate|soon|next/)
  expect(addressOf('What is Dristi?')).toBe('#about')
})

test('a secret countdown names no event, and asks for the page again when it opens', async () => {
  vi.setSystemTime(starts - hour)
  render(
    <FestivalHero
      festival={{ ...festival, isSecret: true, summary: 'A secret word' }}
      arenas={[]}
      hasPlan={false}
      discordUrl="https://discord.gg/made-up"
      madeAt={Date.now()}
    />,
  )
  await wait(0)
  expect(tiles()).toBe('00 days 01 hours 00 minutes 00 seconds')
  expect(screen.queryByText('A secret word')).toBeNull()
  expect(screen.getByRole('link', { name: /^Join Discord/ })).toBeTruthy()
  expect(link('Register a team')).toBeNull()
  await later(hour)
  expect(screen.getByText('Dristi is on')).toBeTruthy()
  expect(screen.queryByRole('link', { name: 'See the boards' })).toBeNull()
  await wait(15_000)
  expect(refresh).toHaveBeenCalled()
})
