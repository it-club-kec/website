import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ToastProvider } from '@/components/toast'
import type { ActionResult } from '@/lib/action-result'
import { standard } from './edition'
import { saveState } from './state-actions'
import type { FestivalToEdit, NextToEdit } from './state-box'
import { StateForm } from './state-form'

vi.mock('./state-actions', () => ({ saveState: vi.fn() }))

type Saved = Awaited<ReturnType<typeof saveState>>
const hour = 3_600_000
const now = Date.parse('2030-01-01T00:00:00Z')
const at = (hours: number) => new Date(now + hours * hour).toISOString()
const next: NextToEdit = { shown: false, edition: '', line: '', version: 7 }
const festival: FestivalToEdit = {
  ...{ id: 3, title: 'Dristi 9.0', version: null, edition: '9.0', countdown: standard, arenas: [] },
  ...{ detailsShown: true, openedAt: null, isPublished: true, startsAt: at(48), endsAt: at(72) },
}
const form = (
  more: Partial<FestivalToEdit> | null = {},
  soon: Partial<NextToEdit> = {},
  isOther = false,
) => (
  <ToastProvider>
    <StateForm
      festival={more && { ...festival, ...more }}
      next={{ ...next, ...soon }}
      isOther={isOther}
      madeAt={now}
    />
  </ToastProvider>
)
const preview = () => within(screen.getByRole('region', { name: 'How it looks' }))
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const pick = (name: RegExp) => fireEvent.click(screen.getByRole('radio', { name }))
const picked = () =>
  within(screen.getByRole('radiogroup', { name: 'Dristi' }))
    .getAllByRole<HTMLInputElement>('radio')
    .find(({ checked }) => checked)?.value
const save = () =>
  act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save and show it' })))

beforeEach(() => {
  vi.useFakeTimers({ now })
  Element.prototype.scrollIntoView = vi.fn()
  vi.mocked(saveState).mockResolvedValue({ ok: true, data: { nextVersion: 8, version: 1 } })
})
afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})

test('starts with what visitors see now, and the clock turns a countdown into "on"', async () => {
  const { unmount } = render(form())
  expect(picked()).toBe('countdown')
  expect(screen.getByText('Now: Countdown')).toBeTruthy()
  vi.setSystemTime(now + 48 * hour - 60_000)
  await act(() => vi.advanceTimersByTimeAsync(60_000))
  expect(screen.getByText('Now: Dristi is on')).toBeTruthy()
  unmount()

  const { unmount: close } = render(form({}, { shown: true }))
  expect(picked()).toBe('unsure')
  close()
  vi.setSystemTime(now)
  render(form({ openedAt: at(-1) }))
  expect(picked()).toBe('on')
})

test('each state shows only its own fields and sends only those', async () => {
  render(form())
  pick(/^Not sure yet/)
  expect(screen.queryByLabelText('Words at zero')).toBeNull()
  type('One sentence', 'Ask us on Discord')
  expect(preview().getByText('Ask us on Discord')).toBeTruthy()
  await save()
  expect(saveState).toHaveBeenLastCalledWith({
    ...{ state: 'unsure', nextVersion: 7, edition: '', line: 'Ask us on Discord' },
  })

  pick(/^Dristi is on/)
  expect(screen.queryByLabelText('One sentence')).toBeNull()
  type('Words at the top', 'Come in')
  expect(preview().getByText('Come in')).toBeTruthy()
  await save()
  expect(saveState).toHaveBeenLastCalledWith({
    ...{ state: 'on', festival: 3, nextVersion: 8, version: 1, edition: '9.0', after: 'Come in' },
  })
})

test('a countdown goes to the start or to a chosen time, with the events or without', async () => {
  render(form())
  expect(preview().getByText('Dristi starts')).toBeTruthy()
  pick(/^A time I choose/)
  expect(preview().getByText('Choose a day and a time.')).toBeTruthy()
  type('Day and time', '2030-01-02T05:45')
  type('Words above the numbers', 'Doors open in')
  expect(preview().getByText('Doors open')).toBeTruthy()
  expect(preview().getByText('2 January 2030, 05:45')).toBeTruthy()
  pick(/^Keep them secret/)
  expect(preview().getByText(/No word about the events/)).toBeTruthy()
  await save()
  expect(saveState).toHaveBeenCalledWith({
    ...{ state: 'countdown', festival: 3, nextVersion: 7, version: null, edition: '9.0' },
    ...{ after: 'Dristi is on', details: false, own: true },
    ...{ to: '2030-01-02T05:45', words: 'Doors open in' },
  })
})

test('without a festival only "not sure yet" is possible, and it says why', async () => {
  render(form(null))
  expect(screen.getByRole<HTMLInputElement>('radio', { name: /^Countdown/ }).disabled).toBe(true)
  expect(screen.getByRole<HTMLInputElement>('radio', { name: /^Dristi is on/ }).disabled).toBe(true)
  expect(screen.getByText('For a countdown the site needs a festival')).toBeTruthy()
  await save()
  expect(saveState).toHaveBeenCalledWith(expect.objectContaining({ state: 'unsure' }))
})

test('says when visitors would not see it', () => {
  const { unmount } = render(form({ isPublished: false }))
  expect(screen.getByText('Dristi 9.0 is a draft')).toBeTruthy()
  unmount()
  const { unmount: close } = render(form({}, {}, true))
  expect(screen.getByText('Visitors see another festival')).toBeTruthy()
  expect(screen.getByText('Now: another one')).toBeTruthy()
  close()
  render(form({ startsAt: at(-1) }))
  pick(/^Countdown/)
  expect(screen.getByText('The festival has started already')).toBeTruthy()
})

test('a second save counts from the first, and words typed in between stay', async () => {
  let answer: (result: Saved) => void = () => {}
  vi.mocked(saveState).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
  const { rerender } = render(form())
  type('Number', '9.1')
  await save()
  type('Number', '9.2')
  await act(async () => answer({ ok: true, data: { nextVersion: 8, version: 1 } }))
  // Somebody else saved in the meantime, and the page was loaded again with their version.
  rerender(form({ version: 2, edition: '8.0' }, { version: 9 }))
  expect((screen.getByLabelText('Number') as HTMLInputElement).value).toBe('9.2')
  await save()
  expect(saveState).toHaveBeenLastCalledWith(
    expect.objectContaining({ version: 1, nextVersion: 8, edition: '9.2' }),
  )
})

test('a save that breaks off says so, and can be sent again', async () => {
  vi.mocked(saveState).mockRejectedValueOnce(new Error('offline'))
  render(form())
  type('Number', '9.1')
  await save()
  expect(screen.queryByText('Saved. The site shows it now.')).toBeNull()
  expect(screen.getAllByRole('alert').length).toBeGreaterThan(0)
  await save()
  expect(saveState).toHaveBeenCalledTimes(2)
  expect(screen.getByText('Saved. The site shows it now.')).toBeTruthy()
})

test('an error stands at its field, and nothing typed is lost', async () => {
  const refusal: ActionResult<never> = {
    ...{ ok: false, problem: 'invalid', message: 'Check the marked fields.' },
    fields: { edition: 'Use letters, numbers, dots and spaces, like 4.0.' },
  }
  vi.mocked(saveState).mockResolvedValue(refusal)
  render(form())
  type('Number', '4,0')
  await save()
  const field = screen.getByLabelText<HTMLInputElement>('Number')
  expect(field.getAttribute('aria-invalid')).toBe('true')
  expect(field.value).toBe('4,0')
})
