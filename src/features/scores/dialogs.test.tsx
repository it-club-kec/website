import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { ToastProvider } from '@/components/toast'
import { changeChallenge, removeHint } from './challenge-actions'
import { BringBackChallenge } from './challenge-menu'
import { HintBox } from './hint-box'
import type { PointLine } from './lines'
import { removeGame, saveResult } from './match-actions'
import { MatchList } from './match-list'
import type { StaffMatch } from './matches'
import { PointLines } from './point-lines'
import { givePoints, undoPoints } from './points-actions'
import { usePoints } from './points-dialog'

vi.mock('./match-actions', () => ({
  ...{ saveResult: vi.fn(), planGame: vi.fn(), removeGame: vi.fn(), changeMatch: vi.fn() },
}))
vi.mock('./challenge-actions', () => ({
  ...{ changeChallenge: vi.fn(), addHint: vi.fn(), changeHint: vi.fn(), removeHint: vi.fn() },
}))
vi.mock('./points-actions', () => ({ givePoints: vi.fn(), undoPoints: vi.fn() }))

// jsdom has dialogs, but cannot open them or scroll.
Element.prototype.scrollIntoView = () => Promise.resolve()
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
  this.querySelector<HTMLElement>('input, button')?.focus()
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
}

const user = userEvent.setup()
beforeEach(() => void vi.resetAllMocks())

const side = (id: number, name: string) => ({ id, name, blocked: false })
const matchOf = (id: number, more: Partial<StaffMatch> = {}): StaffMatch => ({
  ...{ id, version: 1, game: 'Chess', round: 1, slot: id, state: 'next', at: null },
  ...{ score1: null, score2: null, team1: `A${id}`, team2: `B${id}` },
  sides: [side(id * 10, `A${id}`), side(id * 10 + 1, `B${id}`)],
  ...more,
})
const list = (matches: StaffMatch[]) => (
  <ToastProvider>
    <MatchList event={1} teams={[]} matches={matches} />
  </ToastProvider>
)
const dialog = () => screen.getByRole('dialog')
const button = (name: string | RegExp) => within(dialog()).getByRole('button', { name })
const openMatch = async (id: number) =>
  user.click(screen.getAllByRole('button', { name: `Result, A${id} against B${id}` })[0]!)
const sent = () => vi.mocked(saveResult).mock.calls.map(([values]) => values)
const answer = (data: unknown) => ({ ok: true, data }) as never

/** An answer that comes when the test says so. */
function later() {
  let give: (value: unknown) => void = () => {}
  const promise = new Promise((resolve) => (give = resolve))
  return { promise: promise as never, give: (value: unknown) => act(async () => give(value)) }
}

test('Enter never throws a later result away, only its own button does', async () => {
  vi.mocked(saveResult).mockResolvedValue(answer({ state: 'later' }))
  render(list([matchOf(1)]))
  await openMatch(1)
  await user.click(button('One more for A1'))
  button('Finished').focus()
  await user.keyboard('{Enter}')
  await screen.findByText('The next match has started already')
  await user.keyboard('{Enter}{Enter}')
  await user.type(screen.getByLabelText('A1'), '{Enter}')
  expect(sent().filter(({ clearLater }) => clearLater)).toEqual([])

  vi.mocked(saveResult).mockResolvedValue(answer({ state: 'saved' }))
  await user.click(button('Change it anyway'))
  expect(sent().at(-1)).toMatchObject({ clearLater: true, state: 'done', score1: '1' })
})

test('after other numbers the question about the later match is asked again', async () => {
  vi.mocked(saveResult).mockResolvedValue(answer({ state: 'later' }))
  render(list([matchOf(1)]))
  await openMatch(1)
  await user.click(button('One more for A1'))
  await user.click(button('Finished'))
  await user.click(button('One more for A1'))
  expect(screen.queryByText('The next match has started already')).toBeNull()
  await user.type(screen.getByLabelText('A1'), '{Enter}')
  expect(sent()).toHaveLength(2)
  expect(sent()[1]).toMatchObject({ clearLater: false, score1: '2' })
})

test('Enter does not replace the result of somebody else', async () => {
  const match = matchOf(1, { version: 5, state: 'done', score1: 0, score2: 3 })
  vi.mocked(saveResult).mockResolvedValue(answer({ state: 'theirs', match }))
  for (const name of ['Finished', 'Still playing']) {
    vi.mocked(saveResult).mockClear()
    const { unmount } = render(list([matchOf(1)]))
    await openMatch(1)
    await user.click(button('One more for A1'))
    button(name).focus()
    await user.keyboard('{Enter}')
    await screen.findByText('Somebody else saved this match first')
    await user.keyboard('{Enter}{Enter}')
    expect(sent()).toHaveLength(1)
    await user.click(button(name))
    expect(sent()[1]).toMatchObject({ version: 5, score1: '1', score2: '0' })
    unmount()
  }
})

test('a late answer leaves the dialog of another match and its numbers alone', async () => {
  const { promise, give } = later()
  vi.mocked(saveResult).mockReturnValue(promise)
  render(list([matchOf(1), matchOf(2)]))
  await openMatch(1)
  await user.click(button('One more for A1'))
  await user.click(button('Finished'))
  await user.click(button('Close'))
  await openMatch(2)
  await user.click(button('One more for B2'))
  await give({ ok: true, data: { state: 'saved' } })
  expect(await screen.findByText('Saved: A1 1, B1 0')).toBeTruthy()
  expect((within(dialog()).getByLabelText('B2') as HTMLInputElement).value).toBe('1')
})

test('a late answer that saved nothing says so', async () => {
  const { promise, give } = later()
  vi.mocked(saveResult).mockReturnValue(promise)
  render(list([matchOf(1), matchOf(2)]))
  await openMatch(1)
  await user.click(button('One more for A1'))
  await user.click(button('Finished'))
  await user.click(button('Close'))
  await openMatch(2)
  await give({ ok: true, data: { state: 'later' } })
  expect(await screen.findByText(/^Not saved: A1 against B1/)).toBeTruthy()
  expect(screen.queryByText('The next match has started already')).toBeNull()
})

test('focus stays on the page when the card of the match goes away', async () => {
  vi.mocked(saveResult).mockResolvedValue(answer({ state: 'saved' }))
  const { rerender } = render(list([matchOf(1)]))
  await openMatch(1)
  await user.click(button('One more for A1'))
  await user.click(button('Finished'))
  rerender(list([matchOf(1, { state: 'done', score1: 1, score2: 0 })]))
  await vi.waitFor(() => expect(document.activeElement?.textContent).toBe('Plan a game'))
})

function Points() {
  const { ask, dialog } = usePoints()
  return (
    <>
      {['Red', 'Blue'].map((name, index) => (
        <button key={name} onClick={() => ask({ team: { id: index + 1, name }, way: 'give' })}>
          Points for {name}
        </button>
      ))}
      {dialog}
    </>
  )
}
const writeLine = async (team: string) => {
  await user.click(screen.getByRole('button', { name: `Points for ${team}` }))
  await user.type(screen.getByLabelText('Points'), '10')
  await user.type(screen.getByLabelText('Reason'), 'Best demo')
}
const given = () => vi.mocked(givePoints).mock.calls.map(([values]) => values)

test('Enter never counts the same points twice, only its own button does', async () => {
  vi.mocked(givePoints).mockResolvedValue(answer('same_line'))
  render(<Points />, { wrapper: ToastProvider })
  await writeLine('Red')
  button('Save the points').focus()
  await user.keyboard('{Enter}')
  await screen.findByText('The same line was saved a moment ago')
  await user.keyboard('{Enter}{Enter}')
  await user.type(screen.getByLabelText('Reason'), '{Enter}')
  expect(given().filter(({ again }) => again)).toEqual([])
  await user.click(button('Add it a second time'))
  expect(given().at(-1)).toMatchObject({ again: true, requestId: given()[0]!.requestId })
  // Other words are another line, and nobody was asked about that one.
  await user.type(screen.getByLabelText('Reason'), ' of all{Enter}')
  expect(given().at(-1)).toMatchObject({ again: false, reason: 'Best demo of all' })
})

test('a late answer for one team keeps what was typed for the next', async () => {
  const { promise, give } = later()
  vi.mocked(givePoints).mockReturnValue(promise)
  render(<Points />, { wrapper: ToastProvider })
  await writeLine('Red')
  await user.click(button('Save the points'))
  await user.click(button('Close'))
  await writeLine('Blue')
  await give({ ok: true, data: 'saved' })
  await screen.findByText('Saved: 10 points for Red')
  expect((within(dialog()).getByLabelText('Reason') as HTMLInputElement).value).toBe('Best demo')
})

test('says that a line was undone in between', async () => {
  vi.mocked(givePoints).mockResolvedValue(answer('undone'))
  render(<Points />, { wrapper: ToastProvider })
  await writeLine('Red')
  await user.click(button('Save the points'))
  await screen.findByText(/^Not counted: .*undone/)
  expect(screen.queryByText(/It counts once/)).toBeNull()
})

const lineOf = (id: number, isUndone = false): PointLine => ({
  ...{ id, points: 10, reason: `Reason ${id}`, at: '2030-01-12T10:00:00Z' },
  ...{ team: { id: 1, name: 'Red' }, by: 'you', kind: 'hand', isUndone },
})
const lines = (...all: PointLine[]) => (
  <ToastProvider>
    <PointLines event={1} lines={all} />
  </ToastProvider>
)
const askUndo = (id: number) =>
  user.click(screen.getByRole('button', { name: `Undo +10 for Red, Reason ${id}` }))

test('an error of one line is not in the dialog of the next', async () => {
  vi.mocked(undoPoints).mockResolvedValue({
    ...{ ok: false, problem: 'refused', message: 'This line cannot be undone.' },
  })
  render(lines(lineOf(1), lineOf(2)))
  await askUndo(1)
  await user.click(button('Undo the points'))
  await screen.findByText('This line cannot be undone.')
  await user.click(button('Cancel'))
  await askUndo(2)
  expect(screen.queryByText('This line cannot be undone.')).toBeNull()
})

test('a late undo leaves the question about another line open', async () => {
  const { promise, give } = later()
  vi.mocked(undoPoints).mockReturnValue(promise)
  render(lines(lineOf(1), lineOf(2)))
  await askUndo(1)
  await user.click(button('Undo the points'))
  await user.click(button('Cancel'))
  await askUndo(2)
  await give({ ok: true, data: undefined })
  await screen.findByText('Undone')
  within(dialog()).getByText(/Reason 2/)
})

test('focus stays at the line when its Undo button is gone', async () => {
  vi.mocked(undoPoints).mockResolvedValue({ ok: true, data: undefined })
  const { rerender } = render(lines(lineOf(1), lineOf(2)))
  await askUndo(2)
  await user.click(button('Undo the points'))
  rerender(lines(lineOf(1), lineOf(2, true)))
  await vi.waitFor(() => expect(document.activeElement?.textContent).toContain('Reason 2'))
  expect(document.activeElement?.tagName).toBe('LI')
})

test('focus goes to the way to plan a game when the last game is removed', async () => {
  vi.mocked(removeGame).mockResolvedValue({ ok: true, data: undefined })
  const all = (matches: StaffMatch[]) => (
    <ToastProvider>
      <MatchList event={1} teams={[1, 2].map((id) => side(id, `T${id}`))} matches={matches} />
    </ToastProvider>
  )
  const { rerender } = render(all([matchOf(1)]))
  await user.click(screen.getByRole('button', { name: 'Remove the matches of Chess' }))
  await user.click(button('Remove'))
  rerender(all([]))
  await vi.waitFor(() => expect(document.activeElement?.textContent).toBe('Plan a game'))
})

test('focus goes to the tile of a challenge that came back', async () => {
  vi.mocked(changeChallenge).mockResolvedValue({ ok: true, data: undefined })
  const page = (isBack: boolean) => (
    <ToastProvider>
      {isBack ? (
        <button id="challenge-7">Riddle</button>
      ) : (
        <BringBackChallenge id={7} title="Riddle" />
      )}
    </ToastProvider>
  )
  const { rerender } = render(page(false))
  await user.click(screen.getByRole('button', { name: 'Bring back Riddle' }))
  rerender(page(true))
  await vi.waitFor(() => expect(document.activeElement?.id).toBe('challenge-7'))
})

test('hints: no old error in the next question, and focus after one is deleted', async () => {
  const hint = (id: number) => ({ id, body: `Hint ${id}`, shown_at: '2030-01-01T00:00:00Z' })
  const box = (...ids: number[]) => (
    <ToastProvider>
      <HintBox challenge={1} hints={ids.map(hint)} now={0} />
    </ToastProvider>
  )
  vi.mocked(removeHint).mockResolvedValueOnce({
    ok: false,
    problem: 'changed',
    message: 'Changed.',
  })
  const { rerender } = render(box(1, 2))
  await user.click(screen.getByRole('button', { name: 'Delete hint 1' }))
  await user.click(button('Delete'))
  await screen.findByText('Changed.')
  await user.click(button('Cancel'))
  await user.click(screen.getByRole('button', { name: 'Delete hint 2' }))
  expect(screen.queryByText('Changed.')).toBeNull()
  vi.mocked(removeHint).mockResolvedValue({ ok: true, data: undefined })
  await user.click(button('Delete'))
  rerender(box(1))
  await vi.waitFor(() => expect(document.activeElement?.textContent).toBe('Add a hint'))
})
