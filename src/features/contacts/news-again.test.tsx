import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { waitingName, wantNewsAgain } from './actions'
import { NewsAgain } from './news-again'

vi.mock('next/navigation', () => ({ useRouter: () => ({ bfcacheId: 'one' }) }))
vi.mock('./actions', () => ({ waitingName: vi.fn(), wantNewsAgain: vi.fn() }))

beforeEach(() => {
  vi.mocked(wantNewsAgain)
    .mockReset()
    .mockResolvedValue({ ok: true, data: { result: 'back' } })
})

test('shows the name that waits, and changes nothing before the button is pressed', async () => {
  vi.mocked(waitingName).mockResolvedValue({ ok: true, data: { name: 'Test Person' } })
  render(<NewsAgain />)
  await screen.findByText(/The name on our list will be “Test Person”\./)
  expect(wantNewsAgain).not.toHaveBeenCalled()
  await act(async () => void fireEvent.click(screen.getByRole('button')))
  expect(wantNewsAgain).toHaveBeenCalledTimes(1)
  screen.getByText('You are on the list again')
})

test('works without the name too', async () => {
  vi.mocked(waitingName).mockRejectedValue(new Error('no internet'))
  await act(async () => void render(<NewsAgain />))
  expect(screen.queryByText(/The name on our list/)).toBeNull()
  screen.getByRole('button', { name: 'Yes, I want news again' })
})
