import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useNow } from './use-now'

const start = Date.parse('2027-02-01T09:58:30+05:45')
const opens = Date.parse('2027-02-01T10:00:00+05:45')
const old = start - 3_600_000

beforeEach(() => void vi.useFakeTimers({ now: start }))
afterEach(() => void vi.useRealTimers())

const pass = (milliseconds: number) => act(() => vi.advanceTimersByTime(milliseconds))

test('first draws the time of the page, then the real one', () => {
  const seen: number[] = []
  renderHook(() => seen.push(useNow(old, [opens])))
  expect(seen[0]).toBe(old)
  expect(seen.at(-1)).toBe(start)
})

test('moves exactly at the moment, not before', () => {
  const { result } = renderHook(() => useNow(old, [opens, opens + 90_000]))
  pass(89_999)
  expect(result.current).toBeLessThan(opens)
  pass(1)
  expect(result.current).toBe(opens)
  pass(90_000)
  expect(result.current).toBe(opens + 90_000)
})

test('waits with one timer, wakes at most once a minute, and stops with the page', () => {
  let drawn = 0
  const { unmount } = renderHook(() => {
    drawn++
    return useNow(start, [opens + 86_400_000])
  })
  const before = drawn
  for (let minute = 0; minute < 10; minute++) pass(60_000)
  expect(drawn - before).toBe(10)
  expect(vi.getTimerCount()).toBe(1)
  unmount()
  expect(vi.getTimerCount()).toBe(0)
})

test('after sleep it is right again within a minute', () => {
  const { result } = renderHook(() => useNow(old, [opens]))
  vi.setSystemTime(opens + 3_600_000)
  pass(60_000)
  expect(result.current).toBeGreaterThanOrEqual(opens + 3_600_000)
})

test('a device with a slow clock goes on from the time of the page', () => {
  const { result } = renderHook(() => useNow(opens - 1000, [opens]))
  expect(result.current).toBe(opens - 1000)
  pass(1000)
  expect(result.current).toBe(opens)
})
