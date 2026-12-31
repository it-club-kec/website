import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ToastProvider, useToast, type Toast } from './toast'

const undo = vi.fn()
const plain: Toast = { message: 'Link copied' }
const withUndo: Toast = { message: 'Moved to trash', action: { label: 'Undo', onPress: undo } }

function Opener({ toast }: { toast: Toast }) {
  const say = useToast()
  return <button onClick={() => say(toast)}>Open</button>
}

function show(toast: Toast) {
  render(
    <ToastProvider>
      <Opener toast={toast} />
    </ToastProvider>,
  )
  const opener = screen.getByRole('button', { name: 'Open' })
  opener.focus()
  fireEvent.click(opener)
  return opener
}

const pass = (time: number) => act(() => vi.advanceTimersByTime(time))
const text = () => screen.getByRole('status').textContent

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  undo.mockClear()
})

test('a message is read out politely and leaves by itself', () => {
  show(plain)
  expect(text()).toBe('Link copied')
  pass(5_900)
  expect(text()).toBe('Link copied')
  pass(100)
  pass(170)
  expect(text()).toBe('')
})

test('a message with an action stays longer', () => {
  show(withUndo)
  pass(9_900)
  expect(text()).toContain('Moved to trash')
  pass(100)
  pass(170)
  expect(text()).toBe('')
})

test('it waits while someone points at it', () => {
  show(plain)
  const card = screen.getByText('Link copied').parentElement as HTMLElement
  pass(5_000)
  fireEvent.pointerEnter(card)
  pass(60_000)
  expect(text()).toBe('Link copied')
  fireEvent.pointerLeave(card)
  pass(1_900)
  expect(text()).toBe('Link copied')
  pass(100)
  pass(170)
  expect(text()).toBe('')
})

test('it waits while the keyboard is on it, and closing gives focus back', () => {
  const opener = show(withUndo)
  act(() => screen.getByRole('button', { name: 'Undo' }).focus())
  pass(60_000)
  expect(text()).toContain('Moved to trash')

  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(undo).toHaveBeenCalledOnce()
  expect(document.activeElement).toBe(opener)
  pass(170)
  expect(text()).toBe('')
})
