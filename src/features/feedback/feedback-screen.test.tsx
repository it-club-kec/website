import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { feedbackOfLink } from './actions'
import { FeedbackScreen } from './feedback-screen'

vi.mock('./actions', () => ({ feedbackOfLink: vi.fn(), sendFeedback: vi.fn() }))
vi.mock('next/navigation', async (load) => ({
  ...(await load<typeof import('next/navigation')>()),
  useRouter: () => ({ bfcacheId: 'one' }),
}))

test('while the forms are off, the page says so and asks the server nothing', () => {
  render(<FeedbackScreen formsOn={false} discordUrl={null} />)
  expect(screen.getByText(/^This form/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Send' })).toBeNull()
  expect(feedbackOfLink).not.toHaveBeenCalled()
})
