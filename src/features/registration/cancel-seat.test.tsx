import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cancelRegistration, placeOfLink } from './actions'
import { CancelSeat } from './cancel-seat'
import type { Cancelled } from './schema'

const visit = vi.hoisted(() => ({ bfcacheId: 'first' }))
vi.mock('next/navigation', async (load) => ({
  ...(await load<typeof import('next/navigation')>()),
  useRouter: () => ({ ...visit }),
}))
vi.mock('./actions', () => ({ cancelRegistration: vi.fn(), placeOfLink: vi.fn() }))

// jsdom cannot scroll.
Element.prototype.scrollIntoView = () => Promise.resolve()

const event = { slug: 'made-up', title: 'Made-up workshop' }
const refused = { ok: false, problem: 'refused', message: 'This link does not work.' } as const
const answerWith = (result: Cancelled['result']) =>
  vi.mocked(cancelRegistration).mockResolvedValue({ ok: true, data: { result, event } })
const reload = vi.fn()
const press = () => userEvent.click(screen.getByRole('button', { name: 'Give my place back' }))

beforeEach(() => {
  vi.mocked(cancelRegistration).mockReset()
  vi.mocked(placeOfLink).mockReset().mockResolvedValue(refused)
  vi.stubGlobal('location', { hash: '#id=first&version=1&code=made-up', reload })
})
afterEach(() => void vi.unstubAllGlobals())

test('a second link in the same tab loads the page again, coming back from another page does not', () => {
  render(<CancelSeat />)
  const site = 'https://club.example.test'
  const newURL = `${site}/cancel-seat#id=second`
  fireEvent(window, new HashChangeEvent('hashchange', { oldURL: `${site}/events`, newURL }))
  expect(reload).not.toHaveBeenCalled()
  fireEvent(
    window,
    new HashChangeEvent('hashchange', { oldURL: `${site}/cancel-seat#id=1`, newURL }),
  )
  expect(reload).toHaveBeenCalledOnce()
})

test('coming to the page again starts with the question', async () => {
  answerWith('cancelled')
  const { rerender } = render(<CancelSeat />)
  await press()
  await screen.findByRole('heading', { name: 'Thank you for telling us' })
  visit.bfcacheId = 'second'
  rerender(<CancelSeat />)
  screen.getByRole('heading', { name: 'Give your place back?' })
})

test('an old link does not say that a person who signed up again has no place', async () => {
  answerWith('already')
  render(<CancelSeat />)
  await press()
  await screen.findByRole('heading', { name: 'You gave this place back before' })
  screen.getByText(/your new place is safe/)
  expect(screen.queryByText(/no place/)).toBeNull()
})

test('the question names the event of a right link only', async () => {
  const { unmount } = render(<CancelSeat />)
  await screen.findByText(/^Someone else gets it/)
  unmount()
  const ticket = { size: 1, path: 'M0 0h1v1h-1z' }
  vi.mocked(placeOfLink).mockResolvedValue({
    ok: true,
    data: { event, state: 'seat', ticket, isCancelled: false, reminders: { left: [], chosen: [] } },
  })
  render(<CancelSeat />)
  await screen.findByText(/^Your place at “Made-up workshop”/)
  screen.getByRole('img', { name: 'Your QR code' })
})

test('a failed try does not speak of typed words, because there are none', async () => {
  const message = 'That did not work. Try again in a minute. Nothing you typed is lost.'
  vi.mocked(cancelRegistration).mockResolvedValue({ ok: false, problem: 'failed', message })
  render(<CancelSeat />)
  await press()
  await screen.findByText('That did not work. Try again in a minute.')
})
