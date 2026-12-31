import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { chooseReminders } from './actions'
import { Ticket } from './ticket'

vi.mock('next/navigation', () => ({ useRouter: () => ({ bfcacheId: 'one' }) }))
vi.mock('./actions', () => ({
  chooseReminders: vi.fn(),
  placeOfLink: async () => ({
    ok: true,
    data: {
      event: { slug: 'made-up', title: 'Made up event' },
      state: 'waiting',
      reminders: { left: ['3d', '1d'], chosen: ['1d'] },
    },
  }),
}))

// jsdom does not scroll.
Element.prototype.scrollIntoView = vi.fn()

test('"Saved" goes away when a later save does not work', async () => {
  vi.mocked(chooseReminders)
    .mockResolvedValueOnce({ ok: true, data: undefined } as never)
    .mockResolvedValueOnce({ ok: false, problem: 'failed', message: 'x' })
  render(<Ticket />)
  const save = await screen.findByRole('button', { name: 'Save' })
  await userEvent.click(save)
  await screen.findByText(/^Saved\./)
  await userEvent.click(save)
  await screen.findByText('That did not work. Try again in a minute.')
  expect(screen.queryByText(/^Saved\./)).toBeNull()
})
