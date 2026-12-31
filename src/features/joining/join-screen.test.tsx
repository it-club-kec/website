import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { askToJoin, waitForJoining } from './actions'
import { JoinScreen } from './join-screen'

vi.mock('./actions', () => ({ askToJoin: vi.fn(), waitForJoining: vi.fn() }))

const show = (joiningOpen: boolean) =>
  render(
    <JoinScreen
      joiningOpen={joiningOpen}
      closedText="We are not taking new members right now."
      discordUrl="https://discord.gg/example"
      semesters={[{ value: '3', label: 'Semester 3' }]}
      interests={[{ value: 'code', label: 'Code' }]}
    />,
  )
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: string) =>
  act(async () => void fireEvent.click(screen.getByRole('button', { name })))
const email = 'test@example.test'

async function sendRequest() {
  type('Full name', 'Test Person')
  type('College or personal email', email)
  type('Mobile number', '9812345678')
  type('Semester', '3')
  await press('Send')
}

beforeEach(() => void vi.resetAllMocks())

test('a request that arrived gets the focus on its answer', async () => {
  vi.mocked(askToJoin).mockResolvedValue({ ok: true, data: { result: 'saved' } })
  show(true)
  fireEvent.click(screen.getByLabelText('Code'))
  await sendRequest()
  expect(vi.mocked(askToJoin).mock.calls[0]?.[0]).toEqual({
    name: 'Test Person',
    email,
    phone: '9812345678',
    semester: '3',
    message: '',
    interests: ['code'],
    news: false,
  })
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Request sent' }))
  expect(screen.queryByLabelText('Full name')).toBeNull()
})

test('joining closed while the form was open: the waiting list keeps the email', async () => {
  vi.mocked(askToJoin).mockResolvedValue({ ok: true, data: { result: 'closed' } })
  vi.mocked(waitForJoining).mockResolvedValue({ ok: true, data: { result: 'saved' } })
  show(true)
  await sendRequest()
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Joining is closed' }))
  screen.getByText('Joining closed a moment ago')
  expect(screen.getByLabelText('College or personal email')).toHaveProperty('value', email)

  await press('Tell me when it opens')
  expect(vi.mocked(waitForJoining).mock.calls[0]?.[0]).toEqual({ email })
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'You are on the list' }))
  expect(screen.queryByLabelText('College or personal email')).toBeNull()
})

test('joining opened while the closed page was open: the form comes with the email', async () => {
  vi.mocked(waitForJoining).mockResolvedValue({ ok: true, data: { result: 'open' } })
  show(false)
  expect(screen.queryByLabelText('Full name')).toBeNull()
  type('College or personal email', email)
  await press('Tell me when it opens')
  screen.getByText('Joining opened a moment ago')
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Join the club' }))
  expect(screen.getByLabelText('College or personal email')).toHaveProperty('value', email)
})

test('joining closes and opens again: everything typed is still there', async () => {
  vi.mocked(askToJoin).mockResolvedValue({ ok: true, data: { result: 'closed' } })
  vi.mocked(waitForJoining).mockResolvedValue({ ok: true, data: { result: 'open' } })
  show(true)
  type('What do you want to work on?', 'A robot')
  fireEvent.click(screen.getByLabelText('Code'))
  await sendRequest()
  type('College or personal email', 'other@example.test')
  await press('Tell me when it opens')
  screen.getByText('Joining opened a moment ago')
  const value = (label: string) => screen.getByLabelText<HTMLInputElement>(label).value
  expect(
    ['Full name', 'College or personal email', 'Semester', 'What do you want to work on?'].map(
      value,
    ),
  ).toEqual(['Test Person', 'other@example.test', '3', 'A robot'])
  expect(screen.getByLabelText<HTMLInputElement>('Code').checked).toBe(true)
})

test('a CV goes with the request, and the button takes it away again', async () => {
  vi.mocked(askToJoin).mockResolvedValue({
    ok: false,
    problem: 'invalid',
    message: 'Check the marked fields.',
    fields: { cv: 'This PDF has a password.' },
  })
  show(true)
  const cv = new File(['%PDF-1.7'], 'my-cv.pdf', { type: 'application/pdf' })
  const choose = (file: File) =>
    fireEvent.change(screen.getByLabelText('Choose or drop your CV'), { target: { files: [file] } })
  choose(cv)
  screen.getByText('my-cv.pdf')
  await sendRequest()
  expect(vi.mocked(askToJoin).mock.calls[0]?.[0].cv).toBe(cv)
  screen.getByText('This PDF has a password.')
  await press('Remove the CV')
  await press('Send')
  expect(vi.mocked(askToJoin).mock.calls[1]?.[0]).not.toHaveProperty('cv')

  choose(new File(['MZ'], 'virus.exe', { type: 'application/x-msdownload' }))
  screen.getByText('We cannot use this kind of file')
  choose(new File([new Uint8Array(2_000_001)], 'big.pdf', { type: 'application/pdf' }))
  screen.getByText('This file is too large')
  await press('Send')
  expect(askToJoin).toHaveBeenCalledTimes(2)
})
