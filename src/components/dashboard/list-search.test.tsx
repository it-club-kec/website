import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ActionResult } from '@/lib/action-result'
import { ListTools } from './list-tools'
import { PrivateSearch, type Found } from './private-search'

const replace = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ replace }),
  usePathname: () => '/dashboard/events',
}))

beforeEach(() => {
  vi.useFakeTimers()
  replace.mockClear()
})
afterEach(() => vi.useRealTimers())

const field = () => screen.getByRole<HTMLInputElement>('searchbox')
const type = (value: string) => fireEvent.change(field(), { target: { value } })
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const asked = () => replace.mock.calls.map(([address]) => address)

const list = (words = '', found: number | undefined = 3, show?: string) => (
  <ListTools
    label="Title"
    words={words}
    found={found}
    show={show}
    filters={[{ label: 'All' }, { show: 'draft', label: 'Draft' }]}
    filtersLabel="Which events"
  >
    <p>The list</p>
  </ListTools>
)

test('asks once after a pause, and keeps the filter', async () => {
  render(list('', 3, 'draft'))
  type('g')
  await wait(200)
  type('git & more')
  await wait(200)
  expect(asked()).toEqual([])
  await wait(100)
  expect(asked()).toEqual(['/dashboard/events?show=draft&q=git+%26+more'])
  await wait(1000)
  expect(asked()).toHaveLength(1)
})

test('Enter does not wait, and spaces ask for nothing new', async () => {
  render(list())
  type('git')
  fireEvent.submit(field().form!)
  expect(asked()).toEqual(['/dashboard/events?q=git'])
  type('git ')
  await wait(1000)
  expect(asked()).toHaveLength(1)
})

test('a filter takes the newest words along, and the pause ends', async () => {
  render(list())
  type('git')
  const draft = screen.getByRole('link', { name: 'Draft' })
  expect(draft.getAttribute('href')).toBe('/dashboard/events?show=draft&q=git')
})

test('an answer never takes away what was typed since then, but the Back button changes the field', async () => {
  const { rerender } = render(list())
  type('gi')
  await wait(300)
  type('git')
  rerender(list('gi'))
  expect(field().value).toBe('git')
  await wait(300)
  rerender(list('git'))
  expect(screen.getByRole('status').textContent).toBe('3 found for “git”')
  rerender(list('older words'))
  expect(field().value).toBe('older words')
  await wait(1000)
  expect(asked()).toEqual(['/dashboard/events?q=gi', '/dashboard/events?q=git'])
})

test('Esc and the button of the empty list clear the words and keep the focus in the field', async () => {
  const { rerender } = render(list('zzz', 0))
  expect(screen.queryByText('The list')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Show the whole list' }))
  expect(document.activeElement).toBe(field())
  expect(asked()).toEqual(['/dashboard/events'])
  rerender(list())
  type('git')
  fireEvent.keyDown(field(), { key: 'Escape' })
  expect(field().value).toBe('')
})

test('"/" jumps to the field, but stays a letter in every field', () => {
  render(
    <>
      {list('git')}
      <textarea aria-label="Other" />
    </>,
  )
  const other = screen.getByLabelText('Other')
  other.focus()
  expect(fireEvent.keyDown(other, { key: '/' })).toBe(true)
  expect(document.activeElement).toBe(other)
  other.blur()
  expect(fireEvent.keyDown(document.body, { key: '/', ctrlKey: true })).toBe(true)
  expect(fireEvent.keyDown(document.body, { key: '/' })).toBe(false)
  expect(document.activeElement).toBe(field())
})

test('a later part of a list has no count', () => {
  render(
    <ListTools label="Title" words="git">
      <p>The list</p>
    </ListTools>,
  )
  expect(screen.getByRole('status').textContent).toBe('More for “git”')
})

function slowFinder() {
  const waiting: ((answer: ActionResult<Found>) => void)[] = []
  const find = vi.fn<Parameters<typeof PrivateSearch>[0]['find']>(
    () => new Promise((done) => waiting.push(done)),
  )
  const answer = (words: string, found = 1) =>
    act(async () =>
      waiting.shift()?.({ ok: true, data: { words, found, list: <p>Found {words}</p> } }),
    )
  return { find, answer, fail: () => act(async () => waiting.shift()?.(refused)) }
}
const refused = { ok: false, problem: 'too_many', message: 'Too many tries.' } as const
const people = (find: Parameters<typeof PrivateSearch>[0]['find'], row = 'Everybody') => (
  <PrivateSearch label="Name" most={50} find={find}>
    <p>{row}</p>
  </PrivateSearch>
)

test('people are found without the address, and the newest words win', async () => {
  const { find, answer } = slowFinder()
  render(people(find))
  type('an')
  await wait(300)
  type('anna')
  await wait(300)
  expect(find).toHaveBeenCalledTimes(1)
  await answer('an', 120)
  expect(field().value).toBe('anna')
  expect(find).toHaveBeenLastCalledWith({ words: 'anna' })
  await answer('anna', 120)
  expect(screen.getByText('Found anna')).toBeTruthy()
  expect(screen.getByRole('status').textContent).toBe('The first 50 of 120 found for “anna”')
  expect(replace).not.toHaveBeenCalled()
  type('')
  await wait(300)
  expect(screen.getByText('Everybody')).toBeTruthy()
  expect(screen.getByRole('status').textContent).toBe('')
})

test('an answer that comes after the words are gone shows nothing', async () => {
  const { find, answer } = slowFinder()
  render(people(find))
  type('an')
  await wait(300)
  type('')
  await wait(300)
  await answer('an')
  expect(screen.getByText('Everybody')).toBeTruthy()
  expect(field().value).toBe('')
})

test('found people are asked for again when the list changes, and a problem is said', async () => {
  const { find, answer, fail } = slowFinder()
  const { rerender } = render(people(find))
  type('an')
  await wait(300)
  await answer('an')
  expect(find).toHaveBeenCalledTimes(1)
  rerender(people(find, 'Everybody else'))
  expect(find).toHaveBeenCalledTimes(2)
  await fail()
  expect(screen.getByText('Too many tries.')).toBeTruthy()
  expect(find).toHaveBeenCalledTimes(2)
  fireEvent.submit(field().form!)
  expect(find).toHaveBeenCalledTimes(3)
})
