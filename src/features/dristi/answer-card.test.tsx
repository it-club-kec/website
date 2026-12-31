import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { submitFlag, type FlagAnswer } from './actions'
import { AnswerCard } from './answer-card'
import type { ArenaEvent } from './arena'
import type { CtfBoard } from './board'
import { forgetTeamHere, rememberTeam } from './use-team'

vi.mock('next/navigation', () => ({ useRouter: () => ({ bfcacheId: 'here' }) }))
vi.mock('./actions', () => ({ submitFlag: vi.fn(), enterCode: vi.fn(), forgetTeam: vi.fn() }))

const hour = 3_600_000
const team = { id: 7, name: 'Made Up', event: 1, arena: 'ctf', board: '/dristi/ctf' } as const
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
let solved: number[] = []
const board = (): CtfBoard => ({
  ...{ at: new Date().toISOString(), event: 1, challenges: [], latest: [], lines: [] },
  teams: [{ id: 7, name: 'Made Up', points: 0, place: 1, people: 3, solved }],
})

async function open(flagsOn = true) {
  const event: ArenaEvent = {
    ...{ id: 1, arena: 'ctf', slug: 'made-up', title: 'Made up', summary: '', teamSize: 4 },
    startsAt: new Date(Date.now() - hour).toISOString(),
    endsAt: new Date(Date.now() + hour).toISOString(),
    registration: {
      ...{ way: 'form', googleFormUrl: null, opensAt: null, closesAt: null, closedByHand: false },
      ...{ seatLimit: null, seatsTaken: 0, waitingList: false },
    },
  }
  const challenge = { id: 3, slug: 'puzzle', points: 100, closesAt: event.endsAt }
  render(<AnswerCard {...{ event, challenge, flagsOn }} first={board()} madeAt={Date.now()} />)
  await wait(0)
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(board())),
  )
  solved = []
  rememberTeam(team)
})
afterEach(() => {
  forgetTeamHere('ctf')
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('the browser does not offer the flags of the last player', async () => {
  await open()
  expect(screen.getByLabelText('Flag').getAttribute('autocomplete')).toBe('off')
})

test('a teammate solves it while you type: the news takes the focus', async () => {
  await open()
  act(() => screen.getByLabelText('Flag').focus())
  solved = [3]
  await wait(41_000)
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Flag found' }))
  // The browser must not answer with a board it kept.
  expect(fetch).toHaveBeenCalledWith(
    '/api/live/ctf',
    expect.objectContaining({ cache: 'no-store' }),
  )
})

test('somebody who reads elsewhere on the page keeps the place', async () => {
  await open()
  act(() => screen.getByLabelText('Flag').focus())
  act(() => screen.getByLabelText('Flag').blur())
  solved = [3]
  await wait(41_000)
  expect(screen.getByRole('heading', { name: 'Flag found' })).toBeTruthy()
  expect(document.activeElement).toBe(document.body)
})

test('points that an organizer took back are explained, and there is no form any more', async () => {
  const data: FlagAnswer = { result: 'taken_back', team }
  vi.mocked(submitFlag).mockResolvedValue({ ok: true, data })
  await open()
  fireEvent.change(screen.getByLabelText('Flag'), { target: { value: 'KEC{again}' } })
  fireEvent.click(screen.getByRole('button', { name: 'Submit flag' }))
  await wait(0)
  expect(document.activeElement?.textContent).toMatch(/^An organizer took these points back\./)
  expect(screen.queryByLabelText('Flag')).toBeNull()
})

test('while flags are switched off there is a sentence and no form', async () => {
  await open(false)
  expect(screen.queryByLabelText('Flag')).toBeNull()
  screen.getByText(/switched off/)
})
