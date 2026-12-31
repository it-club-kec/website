import { act, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Yak } from './yak'
import { startYaks } from './yak-moves'
import { YakPortrait } from './yak-portrait'

let stop: () => void
const calm = { matches: false }
const moving = () => document.querySelectorAll('[data-move]').length
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', () => calm)
  calm.matches = false
})
afterEach(() => {
  stop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
const show = (width: number) => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, width, width),
  )
  render(
    <>
      <Yak pose="music" />
      <YakPortrait />
    </>,
  )
  stop = startYaks()
}
async function mostMoving() {
  let most = 0
  for (let i = 0; i < 100; i++) {
    await wait(200)
    most = Math.max(most, moving())
  }
  return most
}

test('one yak at a time moves, and rests again', async () => {
  show(200)
  expect(moving()).toBe(0)
  expect(await mostMoving()).toBe(1)
  let rests = false
  for (let i = 0; i < 40; i++) {
    await wait(200)
    rests ||= moving() === 0
  }
  expect(rests).toBe(true)
})

test('nothing moves for people who asked for less movement', async () => {
  calm.matches = true
  show(200)
  expect(await mostMoving()).toBe(0)
})

test('a small yak beside a name stays still', async () => {
  show(48)
  expect(await mostMoving()).toBe(0)
})

test('pointing at a yak moves it at once, also a small one, and not twice at the same time', async () => {
  show(48)
  const yak = document.querySelector('svg[data-moves]')!
  document.elementsFromPoint = () => [yak.querySelector('use')!]
  fireEvent.pointerOver(yak)
  expect(yak.getAttribute('data-move')).toMatch(/ears|arms|marks|lean/)
  const first = yak.getAttribute('data-move')
  fireEvent.click(yak)
  expect(yak.getAttribute('data-move')).toBe(first)
  await wait(1_400)
  expect(moving()).toBe(0)
  calm.matches = true
  fireEvent.click(yak)
  expect(moving()).toBe(0)
})
