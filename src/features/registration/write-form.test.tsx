import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { ToastProvider } from '@/components/toast'
import { writeToPeople } from './staff-actions'
import { WriteForm } from './write-form'

vi.mock('./staff-actions', () => ({ sendTest: vi.fn(), writeToPeople: vi.fn() }))

// jsdom has no dialogs.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
}

const open = (seat: number) =>
  render(
    <ToastProvider>
      <WriteForm event={1} people={{ seat, waiting: 0, everyone: 0, came: 0 }} />
    </ToastProvider>,
  )

test.each([
  [20, 0],
  [21, 1],
])('for %i people it says when it is one group email', (people, times) => {
  open(people)
  expect(screen.queryAllByText(/one group email/)).toHaveLength(times)
})

test('Enter in the subject asks first, and a second try sends the same email', async () => {
  open(40)
  await userEvent.type(screen.getByLabelText('Message'), 'The lab has few sockets.')
  await userEvent.type(screen.getByLabelText('Subject'), 'Bring a charger{Enter}')
  const dialog = await screen.findByRole('dialog', { name: 'Send to 40 people?' })
  within(dialog).getByText('This cannot be taken back.')
  expect(writeToPeople).not.toHaveBeenCalled()

  vi.mocked(writeToPeople)
    .mockResolvedValueOnce({ ok: false, problem: 'failed', message: 'Try again.' })
    .mockResolvedValueOnce({ ok: true, data: { people: 40 } })
  const send = () => userEvent.click(within(dialog).getByRole('button', { name: 'Send' }))
  await send()
  await within(dialog).findByText('Try again.')
  await send()
  await screen.findByText('40 emails are on the way')
  const [first, second] = vi.mocked(writeToPeople).mock.calls
  expect(first?.[0]).toMatchObject({ event: 1, to: 'seat', subject: 'Bring a charger' })
  expect(second).toEqual(first)
})
