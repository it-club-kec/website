import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { leaveJoiningList } from './actions'
import { LeaveList } from './leave-list'

vi.mock('next/navigation', async (load) => ({
  ...(await load<typeof import('next/navigation')>()),
  useRouter: () => ({ bfcacheId: 'here' }),
}))
vi.mock('./actions', () => ({ leaveJoiningList: vi.fn() }))
vi.mock('@/lib/public-env', async (original) => ({
  ...(await original<object>()),
  turnstileSiteKey: 'made-up-key',
}))
vi.stubGlobal(
  'IntersectionObserver',
  class {
    observe() {}
    disconnect() {}
  },
)
let pass = () => {}
vi.stubGlobal('turnstile', {
  render: (_box: HTMLElement, { callback }: { callback: (token: string) => void }) => {
    pass = () => callback('a person')
    pass()
    return 'widget'
  },
  reset: () => pass(),
  remove: () => {},
})
// jsdom cannot scroll.
Element.prototype.scrollIntoView = () => Promise.resolve()

const action = vi.mocked(leaveJoiningList)
const press = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Leave the list' }))
  // The real script never loads here.
  act(() => document.querySelector('script[src*=turnstile]')?.dispatchEvent(new Event('load')))
}

beforeEach(() => {
  action.mockReset().mockResolvedValue({ ok: true, data: { result: 'left' } })
  history.replaceState(null, '', '#id=made-up&version=1&code=made-up')
})

test('the button sends the link and the proof that a person pressed it', async () => {
  render(<LeaveList />)
  expect(action).not.toHaveBeenCalled()
  await press()
  await screen.findByRole('heading', { name: 'You left the list' })
  expect(action.mock.lastCall).toEqual([{ id: 'made-up', version: 1, code: 'made-up' }, 'a person'])
})

test('what went wrong is told without words about typing', async () => {
  action.mockResolvedValue({
    ok: false,
    problem: 'invalid',
    message: 'Check the marked fields.',
    fields: { code: 'This link is not complete.' },
  })
  render(<LeaveList />)
  await press()
  await screen.findByText(/^This link is not complete\. Open it again/)
  action.mockResolvedValue({
    ok: false,
    problem: 'failed',
    message: 'That did not work. Try again in a minute. Nothing you typed is lost.',
  })
  await press()
  await screen.findByText('That did not work. Try again in a minute.')
})
