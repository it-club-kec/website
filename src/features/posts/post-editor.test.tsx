import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { ToastProvider } from '@/components/toast'
import { savePost, trashPost } from './actions'
import { PostEditor } from './post-editor'
import type { Note } from './review'
import { answerNote } from './review-actions'
import type { EditedPost } from './staff-queries'

const router = vi.hoisted(() => ({ bfcacheId: '1', push: vi.fn(), replace: vi.fn() }))
vi.mock('next/navigation', async (load) => ({
  ...(await load<typeof import('next/navigation')>()),
  useRouter: () => router,
}))
vi.mock('./actions', () => ({
  savePost: vi.fn(),
  trashPost: vi.fn(),
  restorePost: vi.fn(),
  unpublishPost: vi.fn(),
}))
vi.mock('./review-actions', () => ({ answerNote: vi.fn() }))
vi.mock('@/features/media/actions', () => ({ findPictures: vi.fn(), uploadPicture: vi.fn() }))

// jsdom has no popovers, no dialogs and no scrolling.
Element.prototype.scrollIntoView = () => Promise.resolve()
HTMLElement.prototype.hidePopover = () => {}
HTMLElement.prototype.showPopover = () => {}
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
}

const saved: EditedPost = {
  id: 7,
  kind: 'guide',
  version: 1,
  author: 'a',
  authorName: 'Made-up Writer',
  sentAt: null,
  state: 'draft',
  words: {
    title: 'Saved title',
    summary: '',
    slug: 'saved-title',
    theme: 'code',
    level: 'all',
    coverKey: 'ctf-color',
    coverId: '',
    blocks: '[]',
  },
  updatedAt: '2026-12-24T10:00:00Z',
  publishedAt: null,
}
const show = (post: EditedPost | null = null, notes: Note[] = []) =>
  render(
    <ToastProvider>
      <PostEditor
        kind="guide"
        post={post}
        mayPublish={false}
        isLive={false}
        savedAgo=""
        me="me"
        review={{ notes, asked: null, isAuthor: true }}
      />
    </ToastProvider>,
  )
const title = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Title' })
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  vi.mocked(savePost).mockReset()
  vi.mocked(answerNote).mockReset()
})

test('a new guide can be written on after a save that did not reach the site', async () => {
  show()
  await userEvent.type(title(), 'My first guide')
  const { promise, reject } = Promise.withResolvers<never>()
  vi.mocked(savePost).mockReturnValueOnce(promise)
  await press('Save')
  expect(title().closest('[inert]')).not.toBeNull()
  await act(async () => reject(new TypeError('Failed to fetch')))
  expect(await screen.findByText(/We could not reach the site/)).toBeTruthy()
  expect(title().closest('[inert]')).toBeNull()

  const refusal = { ok: false, problem: 'invalid', message: 'Check the marked fields.' } as const
  vi.mocked(savePost).mockResolvedValueOnce({ ...refusal, fields: { title: 'Write a title.' } })
  await press('Save')
  await waitFor(() => expect(screen.getByText('Write a title.')).toBeTruthy())
  expect(title().closest('[inert]')).toBeNull()
  expect(title().value).toBe('My first guide')
})

test('moving to the trash asks first when something is not saved', async () => {
  vi.mocked(trashPost).mockResolvedValue({ ok: true, data: { version: 2, state: 'draft' } })
  show(saved)
  const trash = () =>
    fireEvent.click(screen.getByRole('menuitem', { name: 'Move to trash', hidden: true }))
  await userEvent.type(title(), ' and more')
  trash()
  const dialog = within(screen.getByRole('dialog', { name: 'Move to trash without saving?' }))
  expect(trashPost).not.toHaveBeenCalled()
  await userEvent.click(dialog.getByRole('button', { name: 'Stay here' }))
  expect(trashPost).not.toHaveBeenCalled()
  expect(title().value).toBe('Saved title and more')

  trash()
  await userEvent.click(dialog.getByRole('button', { name: 'Move to trash' }))
  expect(trashPost).toHaveBeenCalledExactlyOnceWith({ id: 7 })
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/dashboard/guides'))
})

test('moving to the trash asks nothing when everything is saved', async () => {
  vi.mocked(trashPost).mockClear()
  show(saved)
  fireEvent.click(screen.getByRole('menuitem', { name: 'Move to trash', hidden: true }))
  await waitFor(() => expect(trashPost).toHaveBeenCalledOnce())
})

test('closing the tab asks only while something is not saved', async () => {
  show(saved)
  const close = () => {
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    return event.defaultPrevented
  }
  expect(close()).toBe(false)
  await userEvent.type(title(), '!')
  expect(close()).toBe(true)
  await userEvent.type(title(), '{Backspace}')
  expect(close()).toBe(false)
})

const block = { id: 5, type: 'text' as const, text: [{ text: 'Seven teams.' }] }
const sentBack: EditedPost = {
  ...saved,
  state: 'changes',
  words: { ...saved.words, summary: 'Short.', blocks: JSON.stringify([block]) },
}
const note = (more: Partial<Note> = {}): Note => ({
  id: 1,
  block,
  kind: 'fix',
  words: 'It was eleven.',
  better: 'Eleven teams.',
  reviewer: 'Made-up Reviewer',
  answer: null,
  canChange: false,
  ...more,
})
const answerSaved = (state: 'changes' | 'in_review') =>
  vi.mocked(savePost).mockImplementation(({ blocks }) =>
    Promise.resolve({
      ok: true,
      data: {
        saved: true,
        id: 7,
        version: 2,
        state,
        words: { ...sentBack.words, blocks },
        pictures: [],
      },
    }),
  )
const lastSent = () => vi.mocked(savePost).mock.lastCall![0]

test('"Use it" puts the better words in, and the tick is saved together with them', async () => {
  answerSaved('in_review')
  show(sentBack, [note()])
  screen.getByRole('heading', { name: '0 of 1 note done' })
  await press('Use it')
  screen.getByRole('heading', { name: '1 of 1 note done' })
  expect(answerNote).not.toHaveBeenCalled()
  await press('Send again')
  expect(lastSent()).toMatchObject({ then: 'review', used: [1] })
  expect(JSON.parse(lastSent().blocks)).toEqual([{ ...block, text: [{ text: 'Eleven teams.' }] }])
})

test('words that changed since the note are never replaced without asking', async () => {
  answerSaved('changes')
  vi.mocked(answerNote).mockResolvedValue({ ok: true, data: undefined })
  const mine = { ...block, text: [{ text: 'Twelve teams.' }] }
  show({ ...sentBack, words: { ...sentBack.words, blocks: JSON.stringify([mine]) } }, [note()])
  await press('Use it')
  const dialog = screen.getByRole('dialog', { name: 'You changed this text already' })
  within(dialog).getByText('Twelve teams.')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Keep mine' }))
  expect(answerNote).toHaveBeenCalledWith({ id: 1, answer: 'kept' })
  await press('Save')
  expect(lastSent()).toMatchObject({ used: [], blocks: JSON.stringify([mine]) })
})

test('a note about a part that is gone stands on top and can be ticked off', async () => {
  vi.mocked(answerNote).mockResolvedValue({ ok: false, problem: 'failed', message: 'No luck.' })
  show(sentBack, [note({ block: { ...block, id: 99 } })])
  const gone = screen.getByRole('region', { name: 'About a part that is gone' })
  expect(within(gone).queryByRole('button', { name: 'Use it' })).toBeNull()
  await userEvent.click(within(gone).getByRole('button', { name: 'Done' }))
  // The server said no, so the note is open again.
  await screen.findByText('No luck.')
  within(gone).getByRole('button', { name: 'Done' })
})

test('open notes are asked about before sending, and Enter only ever saves', async () => {
  answerSaved('changes')
  show(sentBack, [note({ better: '' })])
  // Enter in the title goes on to the summary.
  await userEvent.type(title(), '!{Enter}')
  expect(savePost).not.toHaveBeenCalled()
  // In a field of one line, Enter presses the first button of the form that sends.
  const first = title().form!.querySelector<HTMLElement>('[type="submit"]')!
  expect(first.textContent).toBe('Save')
  await userEvent.click(first)
  await waitFor(() => expect(savePost).toHaveBeenCalledOnce())
  expect(lastSent()).toMatchObject({ then: 'save' })
  await press('Send again')
  expect(savePost).toHaveBeenCalledOnce()
  const dialog = screen.getByRole('dialog', { name: 'Send it with 1 open note?' })
  await userEvent.click(within(dialog).getByRole('button', { name: 'Send again' }))
  await waitFor(() => expect(savePost).toHaveBeenCalledTimes(2))
  expect(lastSent()).toMatchObject({ then: 'review' })
})

test('a draft that was published meanwhile is not saved over it, and says why', async () => {
  const live = { ...sentBack.words, title: 'Saved title' }
  vi.mocked(savePost).mockImplementation(({ opened, title }) => {
    const saved = opened === 'published'
    const words = saved ? { ...live, title } : live
    return Promise.resolve({
      ok: true,
      data: { saved, id: 7, version: 2, state: 'published', words, pictures: [] },
    })
  })
  render(
    <ToastProvider>
      <PostEditor
        kind="guide"
        post={{ ...sentBack, state: 'draft' }}
        mayPublish
        isLive={false}
        savedAgo=""
        me="me"
      />
    </ToastProvider>,
  )
  await userEvent.type(title(), ' and half a')
  await press('Save')
  await screen.findByText(/It was published while you were writing/)
  screen.getByText('Published')
  expect(title().value).toBe('Saved title and half a')
  // Pressing again is a choice, because the page now says that visitors see it.
  await press('Save')
  expect(lastSent()).toMatchObject({ opened: 'published', title: 'Saved title and half a' })
  await waitFor(() => expect(screen.queryByText(/while you were writing/)).toBeNull())
})

test('words that this device kept are offered to the same person only, and joined', async () => {
  // An old row without a cover.
  const base = { ...saved.words, coverKey: null as never }
  const words = { ...saved.words, title: 'Kept title' }
  localStorage.setItem('itclub:words:me:guide:7:a', JSON.stringify({ at: Date.now(), words, base }))
  show({ ...saved, words: { ...base, summary: 'New from somebody else.' } })
  await userEvent.click(await screen.findByRole('button', { name: 'Bring them back' }))
  expect(title().value).toBe('Kept title')
  expect(screen.getByDisplayValue('New from somebody else.')).toBeTruthy()
  cleanup()

  localStorage.clear()
  localStorage.setItem(
    'itclub:words:other:guide:7:a',
    JSON.stringify({ at: Date.now(), words, base }),
  )
  show(saved)
  await act(async () => {})
  expect(screen.queryByRole('button', { name: 'Bring them back' })).toBeNull()
})
