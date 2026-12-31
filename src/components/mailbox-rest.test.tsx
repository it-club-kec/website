import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { MailboxRest } from './mailbox-rest'
import { ToastProvider } from './toast'

const send = vi.fn()

// jsdom has no dialogs.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
}

const show = (waiting: number, room: number, program: 'Gmail' | 'Outlook' = 'Gmail') =>
  render(
    <ToastProvider>
      <MailboxRest id={7} program={program} waiting={waiting} room={room} send={send} />
    </ToastProvider>,
  )

test('Gmail sends only after a yes, and the dialog says how many go now', async () => {
  send.mockResolvedValue({ ok: true, data: { emails: 30 } })
  show(50, 30)
  screen.getByText(/Those that are still useful go out tomorrow\.$/)
  await userEvent.click(screen.getByRole('button', { name: 'Send the rest with Gmail' }))
  const dialog = await screen.findByRole('dialog', { name: 'Send 30 emails with Gmail?' })
  within(dialog).getByText(/The other 20 wait for tomorrow/)
  expect(send).not.toHaveBeenCalled()
  await userEvent.click(within(dialog).getByRole('button', { name: 'Send with Gmail' }))
  expect(send).toHaveBeenCalledExactlyOnceWith({ id: 7 })
  await screen.findByText('30 emails go out with Gmail now')
})

test('without room at Gmail there is no button', () => {
  show(50, 0)
  expect(screen.queryByRole('button', { name: /Gmail/ })).toBeNull()
  screen.getByText('Gmail has reached its limit for today too.')
})

test('a page that says already what waits gets only the button, with the number', () => {
  render(
    <ToastProvider>
      <MailboxRest id={7} program="Gmail" waiting={50} room={30} send={send} isShort />
    </ToastProvider>,
  )
  screen.getByRole('button', { name: 'Send 30 with Gmail' })
  expect(screen.queryByText(/tomorrow/)).toBeNull()
})

test('it says Outlook when that is the mailbox of the club', async () => {
  show(3, 30, 'Outlook')
  await userEvent.click(screen.getByRole('button', { name: 'Send the rest with Outlook' }))
  const dialog = await screen.findByRole('dialog', { name: 'Send 3 emails with Outlook?' })
  within(dialog).getByRole('button', { name: 'Send with Outlook' })
  expect(screen.queryByText(/Gmail/)).toBeNull()
})
