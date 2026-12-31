import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { ToastProvider } from '@/components/toast'
import { PeopleList, type ListedPerson } from './people-list'
import { removePerson } from './staff-actions'

vi.mock('./staff-actions', () => ({ removePerson: vi.fn() }))
// jsdom has no dialogs.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
}

const person = (id: number, more: Partial<ListedPerson> = {}): ListedPerson => ({
  id,
  name: `Person ${id}`,
  email: `person-${id}@example.test`,
  state: 'seat',
  isHere: false,
  ...more,
})
const list = (people: ListedPerson[], isOver = false) => (
  <ToastProvider>
    <PeopleList event={1} people={people} isOver={isOver} />
  </ToastProvider>
)

test('nobody "did not come" when nobody was checked in', () => {
  const { rerender } = render(list([person(1), person(2)], true))
  expect(screen.queryAllByText('Did not come')).toHaveLength(0)
  rerender(list([person(1, { isHere: true }), person(2)], true))
  expect(screen.getAllByText('Did not come')).not.toHaveLength(0)
  expect(screen.getAllByText('Came')).not.toHaveLength(0)
})

test('after a removal the focus goes to the next person, after the last one to a heading', async () => {
  vi.mocked(removePerson).mockResolvedValue({ ok: true, data: undefined })
  const [one, two, three] = [person(1), person(2), person(3)]
  const { rerender } = render(list([one, two, three]))
  const remove = async (name: string, left: ListedPerson[]) => {
    await userEvent.click(screen.getByRole('button', { name: `Remove ${name}` }))
    const dialog = screen.getByRole('dialog', { name: `Remove ${name}?` })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove' }))
    // Without waiting, the part that moves the focus can stay in the queue of `act`. A browser has no such queue.
    await act(async () => rerender(list(left)))
  }
  const gone = (one: ListedPerson): ListedPerson => ({ ...one, state: 'cancelled' })
  await remove('Person 2', [one, gone(two), three])
  await vi.waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove Person 3' })),
  )
  await remove('Person 3', [one, gone(two), gone(three)])
  await vi.waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Coming, 1 person' })),
  )
  await remove('Person 1', [gone(one), gone(two), gone(three)])
  await vi.waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: 'Cancelled, 3 people' }),
    ),
  )
})

test('closing the question while the removal still runs does not lose the focus', async () => {
  let finish = () => {}
  vi.mocked(removePerson).mockImplementation(
    () =>
      new Promise((done) => {
        finish = () => done({ ok: true, data: undefined })
      }),
  )
  const [one, two] = [person(1), person(2)]
  const left = [{ ...one, state: 'cancelled' as const }, two]
  const start = async () => {
    const view = render(list([one, two]))
    await userEvent.click(screen.getByRole('button', { name: 'Remove Person 1' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Remove Person 1?' }))
    await userEvent.click(dialog.getByRole('button', { name: 'Remove' }))
    await userEvent.click(dialog.getByRole('button', { name: 'Cancel' }))
    return async () => {
      await act(async () => finish())
      await act(async () => view.rerender(list(left)))
      return view
    }
  }
  const view = await (await start())()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove Person 2' }))
  view.unmount()

  // Whoever went on to another place stays there.
  const end = await start()
  const search = screen.getByRole('searchbox')
  search.focus()
  await end()
  expect(document.activeElement).toBe(search)
})
