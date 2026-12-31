import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { CtfBoard } from './board'
import { useBoard } from './use-board'

const board = (event: number): CtfBoard => ({
  at: new Date(Date.now()).toISOString(),
  event,
  teams: [],
  challenges: [],
  latest: [],
  lines: [],
})
const ask = vi.fn<typeof fetch>()
let hidden = false

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', ask)
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  ask.mockReset()
  ask.mockImplementation(async () => Response.json(board(ask.mock.calls.length)))
})
afterEach(() => {
  hidden = false
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function Page({ again = true }) {
  const { board: shown, at } = useBoard('ctf', board(0), again)
  return <p>{`${shown?.event} ${at ? 'fresh' : 'old'}`}</p>
}
const shown = () => screen.getByRole('paragraph').textContent
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const look = (away: boolean) =>
  act(async () => {
    hidden = away
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(0)
  })

test('asks at once, then every 30 to 40 seconds', async () => {
  render(<Page />)
  expect(shown()).toBe('0 old')
  await wait(0)
  expect(shown()).toBe('1 fresh')
  await wait(29_000)
  expect(ask).toHaveBeenCalledTimes(1)
  await wait(11_000)
  expect(ask).toHaveBeenCalledTimes(2)
  expect(shown()).toBe('2 fresh')
})

test('screens that opened together do not stay together', async () => {
  vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.9)
  render(<Page />)
  render(<Page />)
  await wait(31_000)
  expect(ask).toHaveBeenCalledTimes(3)
})

test('stops while the page is hidden and looks at once when people come back', async () => {
  render(<Page />)
  await wait(0)
  await look(true)
  await wait(10 * 60_000)
  expect(ask).toHaveBeenCalledTimes(1)
  await look(false)
  expect(ask).toHaveBeenCalledTimes(2)
})

test('going away and back quickly does not ask more often', async () => {
  render(<Page />)
  await wait(0)
  for (let times = 0; times < 20; times++) {
    await look(true)
    await look(false)
  }
  await wait(29_000)
  expect(ask).toHaveBeenCalledTimes(1)
})

test.each([
  ['the network is gone', () => Promise.reject(new TypeError('offline'))],
  ['the database is off', async () => Response.json(null, { status: 503 })],
  ['the answer is no board', async () => new Response('<html>')],
])('keeps the old board when %s, and tries again', async (_, fail) => {
  render(<Page />)
  await wait(0)
  ask.mockImplementationOnce(fail)
  await wait(40_000)
  expect(ask).toHaveBeenCalledTimes(2)
  expect(shown()).toBe('1 fresh')
  await wait(40_000)
  expect(shown()).toBe('3 fresh')
})

test('gives up on an answer that never comes', async () => {
  render(<Page />)
  await wait(0)
  ask.mockImplementationOnce(
    (_, init) =>
      new Promise((__, refuse) =>
        init?.signal?.addEventListener('abort', () => refuse(new Error())),
      ),
  )
  await wait(90_000)
  expect(shown()).toBe('3 fresh')
})

test('looks once when nothing is going on, and again from the start on', async () => {
  const { rerender } = render(<Page again={false} />)
  await wait(10 * 60_000)
  expect(ask).toHaveBeenCalledTimes(1)
  rerender(<Page again />)
  await wait(60_000)
  expect(ask.mock.calls.length).toBeGreaterThan(2)
})

test('says nothing more after people left', async () => {
  const { unmount } = render(<Page />)
  await wait(0)
  unmount()
  await wait(10 * 60_000)
  expect(ask).toHaveBeenCalledTimes(1)
  expect(vi.getTimerCount()).toBe(0)
})
