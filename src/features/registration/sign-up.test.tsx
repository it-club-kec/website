import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Registration } from '@/features/events/event'
import { registerForEvent } from './actions'
import { remindersLeft } from './reminders'
import { SignUp } from './sign-up'

const visit = vi.hoisted(() => ({ bfcacheId: 'first' }))
vi.mock('next/navigation', async (load) => ({
  ...(await load<typeof import('next/navigation')>()),
  useRouter: () => ({ ...visit }),
}))
vi.mock('./actions', () => ({ registerForEvent: vi.fn() }))

const now = Date.parse('2027-02-01T10:00:00+05:45')
const page = (registration: Partial<Registration> = {}, isOn = true) => (
  <SignUp
    event={{
      slug: 'made-up',
      title: 'Made-up workshop',
      place: 'Computer lab',
      startsAt: '2027-02-14T10:00:00+05:45',
      endsAt: '2027-02-14T13:00:00+05:45',
      registration: {
        way: 'form',
        googleFormUrl: null,
        opensAt: null,
        closesAt: '2027-02-01T12:00:00+05:45',
        closedByHand: false,
        seatLimit: 40,
        seatsTaken: 39,
        waitingList: false,
        ...registration,
      },
    }}
    isOn={isOn}
    madeAt={now}
    discordUrl="https://discord.gg/made-up"
    facts="Facts"
    calendar="Calendar"
  />
)
const show = (...how: Parameters<typeof page>) => render(page(...how))

beforeEach(() => void vi.useFakeTimers({ now }))
afterEach(() => void vi.useRealTimers())

test('the form goes away at the moment sign-up closes', () => {
  show()
  screen.getByText('2 hours left')
  screen.getByText('1 seat left')
  for (let minute = 0; minute < 119; minute++) act(() => vi.advanceTimersByTime(60_000))
  act(() => vi.advanceTimersByTime(59_999))
  screen.getByText('1 minute left')
  screen.getByRole('button', { name: 'Save my seat' })
  act(() => vi.advanceTimersByTime(1))
  expect(screen.queryByRole('button', { name: 'Save my seat' })).toBeNull()
  screen.getByText('Closed today, 12:00')
  screen.getByRole('link', { name: 'See other events' })
})

test('a Google Form without its link yet cannot be pressed', () => {
  show({ way: 'google' })
  expect(screen.getByRole('button', { name: 'Fill in the form' }).matches(':disabled')).toBe(true)
  expect(screen.queryByRole('link', { name: /Fill in/ })).toBeNull()
})

test('with sign-up switched off there is no form', () => {
  show({}, false)
  screen.getByText('Sign-up is switched off')
  expect(screen.queryByRole('button')).toBeNull()
})

test('the next person at the same computer sees an empty form, and never the seat of the last one', async () => {
  const cancelLink = 'https://club.example.test/cancel-seat#id=1&version=1&code=made-up'
  const ticket = { size: 1, path: 'M0 0h1v1h-1z' }
  vi.mocked(registerForEvent).mockResolvedValue({
    ok: true,
    data: { result: 'seat', cancelLink, ticket },
  })
  const { rerender } = show()
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Test Person' } })
  fireEvent.change(screen.getByLabelText('College email'), { target: { value: 'a@b.test' } })
  const button = screen.getByRole('button', { name: 'Save my seat' })
  act(() => button.focus())
  await act(() => vi.dynamicImportSettled())
  await act(async () => fireEvent.click(button))
  screen.getByRole('heading', { name: 'Your seat is saved' })
  act(() => (document.activeElement as HTMLElement).blur())
  for (let minute = 0; minute < 120; minute++) act(() => vi.advanceTimersByTime(60_000))
  expect(document.activeElement).toBe(document.body) // Sign-up closed, which is no news for this person.
  vi.setSystemTime(now)
  visit.bfcacheId = 'second'
  rerender(page())
  expect(screen.queryByRole('heading', { name: 'Your seat is saved' })).toBeNull()
  expect(screen.getByLabelText<HTMLInputElement>('College email').value).toBe('')
})

test.each([
  ['in the form', true],
  ['somewhere else', false],
])('when sign-up closes and the focus was %s', (_, wasTyping) => {
  show()
  const field = screen.getByLabelText('Full name')
  act(() => field.focus())
  if (!wasTyping) act(() => field.blur())
  for (let minute = 0; minute < 120; minute++) act(() => vi.advanceTimersByTime(60_000))
  const told = document.activeElement?.textContent?.includes('Closed today, 12:00')
  expect(document.activeElement === document.body).toBe(!wasTyping)
  if (wasTyping) expect(told).toBe(true)
})

test('asks only about reminders that can still come, and ticks the day before', () => {
  show()
  const boxes = () =>
    screen
      .queryAllByRole<HTMLInputElement>('checkbox')
      .filter(({ name }) => name !== 'news')
      .map(({ value, checked }) => [value, checked])
  expect(boxes()).toEqual([
    ['3d', false],
    ['1d', true],
    ['3h', false],
  ])
  const start = Date.parse('2027-02-14T10:00:00+05:45')
  const hour = 60 * 60 * 1000
  expect(remindersLeft('2027-02-14T10:00:00+05:45', start - 25 * hour)).toEqual(['3h'])
  expect(remindersLeft('2027-02-14T10:00:00+05:45', start - 26 * hour)).toEqual(['1d', '3h'])
  expect(remindersLeft('2027-02-14T10:00:00+05:45', start - 4 * hour)).toEqual([])
})
