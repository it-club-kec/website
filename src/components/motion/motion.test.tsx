import { render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { HomeOpening } from './home-opening'
import { Reveal } from './reveal'

let top = 0
let arrive: (section: Element) => void = () => {}

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => ({ top }) as DOMRect,
  )
})

/** One watcher lives as long as the page, so it is made once for all tests. */
vi.stubGlobal(
  'IntersectionObserver',
  class {
    seen = new Set<Element>()
    constructor(tell: (entries: { isIntersecting: boolean; target: Element }[]) => void) {
      arrive = (target) => this.seen.has(target) && tell([{ isIntersecting: true, target }])
    }
    observe = (target: Element) => this.seen.add(target)
    unobserve = (target: Element) => this.seen.delete(target)
  },
)

const section = () => screen.getByText('Words')
const state = () => section().getAttribute('data-reveal')

describe('Reveal', () => {
  test('a section that people already see never waits', () => {
    top = innerHeight - 1
    render(<Reveal>Words</Reveal>)
    expect(state()).toBeNull()
  })

  test.each([
    ['live', undefined],
    ['development, where React runs everything twice', StrictMode],
  ])('a section below the screen waits and then rises once: %s', (_, wrapper) => {
    top = innerHeight
    const { rerender } = render(<Reveal>Words</Reveal>, { wrapper })
    expect(state()).toBe('wait')
    arrive(section())
    expect(state()).toBe('done')
    rerender(<Reveal>Words</Reveal>)
    expect(state()).toBe('done')
  })
})

test('the opening of Home plays on the first visit only', () => {
  const playing = () => screen.getByText('Welcome').hasAttribute('data-opening')
  const { unmount } = render(<HomeOpening>Welcome</HomeOpening>)
  expect(playing()).toBe(true)
  unmount()
  render(<HomeOpening>Welcome</HomeOpening>)
  expect(playing()).toBe(false)
})
