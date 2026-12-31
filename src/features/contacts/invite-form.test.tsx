import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { ToastProvider } from '@/components/toast'
import { sendInvitation } from './actions'
import { InviteForm } from './invite-form'

vi.mock('./actions', () => ({
  sendInvitation: vi.fn(),
  previewInvitation: vi.fn(),
  testInvitation: vi.fn(),
}))
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
}

const send = vi.mocked(sendInvitation)
const group = (canGet: number) => ({ canGet })
const counts = {
  all: group(90),
  hackathons: group(12),
  ctf: group(0),
  workshops: group(1),
  games: group(0),
  kec: group(5),
  other: group(3),
}
const event = { title: 'Made up event', startsAt: '2027-02-14T04:15:00Z' }
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const submit = () => act(async () => void fireEvent.submit(document.querySelector('form')!))

const form = (now = counts, invited = {}) => (
  <ToastProvider>
    <InviteForm
      counts={now}
      invited={invited}
      events={[
        { ...event, id: 1, kind: 'hackathon' },
        { ...event, id: 2, kind: 'talk' },
        { ...event, id: 3, kind: 'ctf' },
      ]}
    />
  </ToastProvider>
)
let show: ReturnType<typeof render>['rerender']
beforeEach(() => {
  send.mockReset().mockResolvedValue({ ok: true, data: { people: 12 } })
  show = render(form()).rerender
})

test('the kind of the event chooses the group, and a group without anybody is not there', () => {
  screen.getByRole('button', { name: 'Send to 12 people' })
  type('Event', '2')
  screen.getByRole('button', { name: 'Send to 1 person' })
  type('Event', '3')
  screen.getByRole('button', { name: 'Send to 90 people' })
  expect(screen.queryByRole('option', { name: /^CTF/ })).toBeNull()
})

test('Enter only asks, and nothing is sent before the answer', async () => {
  type('Subject', 'Come and build')
  type('Your words', 'Two days, one idea.')
  await submit()
  const dialog = screen.getByRole('dialog', { name: 'Send to 12 people?' })
  expect(send).not.toHaveBeenCalled()
  await act(async () => void fireEvent.click(within(dialog).getByRole('button', { name: 'Send' })))
  expect(send).toHaveBeenCalledTimes(1)
  expect(send.mock.lastCall?.[0]).toMatchObject({
    event: '1',
    to: 'hackathons',
    people: 12,
    subject: 'Come and build',
    words: 'Two days, one idea.',
  })
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Your invitation' }))
})

test('when the list changed, the question closes and the next one has the new number', async () => {
  const message = 'The list changed a moment ago.'
  send.mockResolvedValue({ ok: false, problem: 'refused', message })
  type('Subject', 'Come and build')
  type('Your words', 'Two days, one idea.')
  await submit()
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Send' })))
  expect(screen.queryByRole('dialog')).toBeNull()
  screen.getByText(message)
  show(form({ ...counts, hackathons: group(13) }))
  await submit()
  screen.getByRole('dialog', { name: 'Send to 13 people?' })
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Send' })))
  expect(send.mock.lastCall?.[0]).toMatchObject({ people: 13, subject: 'Come and build' })
})

test('who was invited to this event before is left out, and the form says how many', () => {
  show(
    form(counts, {
      1: { all: 12, hackathons: 2 },
      3: { all: 90, hackathons: 12, workshops: 1, kec: 5, other: 3 },
    }),
  )
  screen.getByRole('button', { name: 'Send to 10 people' })
  screen.getByText(/2 people left out: they have an invitation to this event already/)
  type('Event', '2')
  screen.getByRole('button', { name: 'Send to 1 person' })
  expect(screen.queryByText(/left out/)).toBeNull()
  type('Event', '3')
  screen.getByText('Everybody on the list has an invitation to this event already')
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Send to 0 people' }).disabled).toBe(
    true,
  )
})

test('without words it does not even ask', async () => {
  await submit()
  expect(screen.queryByRole('dialog')).toBeNull()
  screen.getByText('Check the marked fields.')
})

test('a chosen group stays, also when nobody is left in it', () => {
  const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
  type('Who gets it', 'hackathons')
  show(form(counts, { 1: { all: 12, hackathons: 12 } }))
  expect(screen.getByLabelText<HTMLSelectElement>('Who gets it').value).toBe('hackathons')
  screen.getByText(/Nobody new in this group\./)
  expect(button('Send to 0 people').disabled).toBe(true)
  type('Event', '2')
  expect(screen.getByLabelText<HTMLSelectElement>('Who gets it').value).toBe('hackathons')
  type('Who gets it', 'all')
  expect(button('Send to 90 people').disabled).toBe(false)
})
