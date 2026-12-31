import { act, render, renderHook, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { redirect } from 'next/navigation'
import { Component, type ReactNode } from 'react'
import { UnrecognizedActionError } from 'next/dist/client/components/unrecognized-action-error'
import { expect, test, vi } from 'vitest'
import type { ActionResult } from './action-result'
import { useAction } from './use-action'

test('a second call while the first is running does nothing', async () => {
  let finish: (result: ActionResult<null>) => void = () => {}
  const action = vi.fn(() => new Promise<ActionResult<null>>((resolve) => (finish = resolve)))
  const { result } = renderHook(() => useAction(action))
  act(() => result.current.run())
  expect(result.current.pending).toBe(true)
  act(() => result.current.run())
  expect(action).toHaveBeenCalledOnce()
  await act(async () => finish({ ok: true, data: null }))
  expect(result.current.pending).toBe(false)
})

class Boundary extends Component<{ children: ReactNode }, { digest?: string }> {
  override state: { digest?: string } = {}
  static getDerivedStateFromError({ digest }: { digest?: string }) {
    return { digest }
  }
  override render() {
    return this.state.digest ?? this.props.children
  }
}

test('a redirect is left to Next and is never shown as a lost connection', async () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  function Leave() {
    const { run, message } = useAction(async () => redirect('/parts'))
    return <button onClick={() => run()}>{message ?? 'Leave'}</button>
  }
  render(
    <Boundary>
      <Leave />
    </Boundary>,
  )
  await userEvent.click(screen.getByRole('button'))
  await screen.findByText(/^NEXT_REDIRECT.*\/parts/)
  quiet.mockRestore()
})

test.each([
  ['a page from before a new release', new UnrecognizedActionError(), /^This page is old/],
  ['a lost connection', new TypeError('Failed to fetch'), /^We could not reach the site/],
])('%s has its own words', async (_, error, words) => {
  const { result } = renderHook(() => useAction(() => Promise.reject(error)))
  await act(async () => result.current.run())
  expect(result.current.message).toMatch(words)
})
