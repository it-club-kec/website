import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import type { ComponentProps } from 'react'
import { ToastProvider } from '@/components/toast'
import { publishPost } from './actions'
import type { Note } from './review'
import { addNote, askForChanges, removeNote } from './review-actions'
import { ReviewReader } from './review-reader'

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', async (load) => ({
  ...(await load<typeof import('next/navigation')>()),
  useRouter: () => router,
}))
vi.mock('./actions', () => ({ publishPost: vi.fn() }))
vi.mock('./review-actions', () => ({
  addNote: vi.fn(),
  askForChanges: vi.fn(),
  changeNote: vi.fn(),
  removeNote: vi.fn(),
}))

// jsdom has no dialogs, no popovers and no scrolling.
Element.prototype.scrollIntoView = () => Promise.resolve()
HTMLElement.prototype.hidePopover = () => {}
HTMLElement.prototype.showPopover = () => {}
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
}

type Props = ComponentProps<typeof ReviewReader>
const post: Props['post'] = {
  id: 7,
  kind: 'article',
  version: 3,
  state: 'in_review',
  isSecond: false,
  text: 'Made-up Writer, club writer. Sent yesterday.',
  address: '/blog/made-up',
  theme: 'Story',
  level: null,
  cover: { src: '/cover.svg', width: 16, height: 9, alt: '' },
  pictures: {},
  isLive: false,
  title: 'A title',
  summary: 'A summary',
  blocks: [
    { id: 1, type: 'heading', text: 'Start' },
    { id: 2, type: 'text', text: [{ text: 'Seven teams.' }] },
  ],
  checks: { words: true, cover: true, pictures: true },
}
const note = (more: Partial<Note> = {}): Note => ({
  id: 1,
  block: { id: 2, type: 'text', text: [{ text: 'Seven teams.' }] },
  kind: 'fix',
  words: 'It was eleven.',
  better: '',
  reviewer: 'Made-up Reviewer',
  answer: null,
  canChange: true,
  ...more,
})
const page = (more: Partial<Props['post']> = {}, notes: Note[] = []) => (
  <ToastProvider>
    <ReviewReader post={{ ...post, ...more }} notes={notes} asked={null} />
  </ToastProvider>
)
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const ok = { ok: true as const, data: undefined }

beforeEach(() => vi.clearAllMocks())

test('a note goes to its block, and better words only when they are different', async () => {
  vi.mocked(addNote).mockResolvedValue(ok)
  render(page())
  const second = () => screen.getAllByRole('button', { name: 'Add a note to this block' })[1]!
  await userEvent.click(second())
  expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Your note' }))
  await userEvent.type(screen.getByRole('textbox', { name: 'Your note' }), 'It was eleven.')
  await press('Suggest words')
  await press('Save note')
  const sent = {
    id: 7,
    version: 3,
    block: post.blocks[1],
    kind: 'fix',
    words: 'It was eleven.',
    better: '',
  }
  expect(addNote).toHaveBeenLastCalledWith(sent)
  await waitFor(() => expect(document.activeElement).toBe(second()))

  await userEvent.click(second())
  await userEvent.type(screen.getByRole('textbox', { name: 'Your note' }), 'Again')
  await press('Suggest words')
  const better = screen.getByRole('textbox', { name: 'Better words' })
  expect(better).toHaveProperty('value', 'Seven teams.')
  await userEvent.clear(better)
  await userEvent.type(better, 'Eleven teams.')
  await press('Save note')
  expect(addNote).toHaveBeenLastCalledWith({ ...sent, words: 'Again', better: 'Eleven teams.' })
})

test('Enter never publishes and never sends the article back', async () => {
  vi.mocked(addNote).mockResolvedValue(ok)
  render(page())
  await userEvent.type(
    screen.getByRole('textbox', { name: 'A few words to the writer' }),
    'Lovely{Enter}read{Control>}{Enter}{/Control}',
  )
  await userEvent.click(screen.getAllByRole('button', { name: 'Add a note to this block' })[0]!)
  await userEvent.type(screen.getByRole('textbox', { name: 'Your note' }), 'Hm{Enter}')
  screen.getByRole('radio', { name: 'Idea' }).focus()
  await userEvent.keyboard('{Enter}')
  expect(publishPost).not.toHaveBeenCalled()
  expect(askForChanges).not.toHaveBeenCalled()
})

test('open "Fix this" notes are asked about before publishing', async () => {
  vi.mocked(publishPost).mockResolvedValue(ok)
  render(page({}, [note(), note({ id: 2, kind: 'idea' }), note({ id: 3, answer: 'done' })]))
  await press('Publish')
  expect(publishPost).not.toHaveBeenCalled()
  const dialog = screen.getByRole('dialog', { name: 'Publish with 1 open note?' })
  await userEvent.click(within(dialog).getByRole('button', { name: 'Publish anyway' }))
  expect(publishPost).toHaveBeenCalledWith({ id: 7, version: 3, openFixes: 1, pictures: {} })
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/dashboard/review'))
})

test('new words of the writer never replace what is being read by themselves', async () => {
  const { rerender } = render(page())
  const typed = screen.getByRole('textbox', { name: 'A few words to the writer' })
  await userEvent.type(typed, 'Lovely')
  rerender(page({ version: 4, title: 'Another title' }))
  screen.getByRole('heading', { name: 'A title' })
  expect(screen.getByRole('alert').textContent).toContain('changed while you were reading')
  await press('Read the new version')
  screen.getByRole('heading', { name: 'Another title' })
  expect(typed).toHaveProperty('value', 'Lovely')
  vi.mocked(askForChanges).mockResolvedValue(ok)
  await press('Ask for changes')
  expect(askForChanges).toHaveBeenCalledWith({ id: 7, version: 4, words: 'Lovely' })
})

test('when nothing that gets public changed, the page goes on by itself', async () => {
  vi.mocked(publishPost).mockResolvedValue({ ok: false, problem: 'failed', message: 'No luck.' })
  const { rerender } = render(page())
  rerender(page({ version: 4 }))
  expect(screen.queryByRole('alert')).toBeNull()
  await press('Publish')
  expect(publishPost).toHaveBeenCalledWith({ id: 7, version: 4, openFixes: 0, pictures: {} })
  expect((await screen.findByRole('alert')).textContent).toContain('No luck.')
  expect(router.push).not.toHaveBeenCalled()
})

const other = { src: '/other.svg', width: 16, height: 9, alt: 'Another cover' }
test.each<[string, Partial<Props['post']>]>([
  ['address', { address: '/blog/other' }],
  ['cover', { cover: other }],
  ['theme', { theme: 'News' }],
  ['level', { level: 'Advanced' }],
  // The post has no new version then, so only the page can notice it.
  ['description of a picture', { version: 3, pictures: { 5: 'Buy this' } }],
])('a new %s alone is news, too', async (_, change) => {
  const { rerender } = render(page())
  rerender(page({ version: 4, ...change }))
  expect(screen.getByRole('alert').textContent).toContain('changed while you were reading')
  await press('Publish')
  expect(publishPost).toHaveBeenCalledWith({ id: 7, version: 3, openFixes: 0, pictures: {} })
})

test('the reviewer sees all that gets public', () => {
  const picture = { ...other, alt: 'Four people at a table' }
  const image = { id: 5, type: 'image' as const, mediaId: 5, caption: '', picture }
  render(page({ kind: 'guide', level: 'Beginner', cover: other, blocks: [image] }))
  for (const words of ['/blog/made-up', 'Story', 'Beginner', 'Another cover'])
    screen.getByText(words)
  screen.getByText('For people who cannot see it: Four people at a table')
})

const typed = () => screen.getByRole('textbox', { name: 'Your note' })
async function typeUnderSecond() {
  await userEvent.click(screen.getAllByRole('button', { name: 'Add a note to this block' })[1]!)
  await userEvent.type(typed(), 'Half a no')
}

test('a typed note stays with its block when another block comes in above', async () => {
  const { rerender } = render(page())
  await typeUnderSecond()
  const blocks = [{ id: 9, type: 'heading' as const, text: 'New' }, ...post.blocks]
  rerender(page({ version: 4, blocks }))
  await press('Read the new version')
  expect(typed()).toHaveProperty('value', 'Half a no')
  expect(typed().closest('.group\\/block')?.textContent).toContain('Seven teams.')
})

test('a typed note about a block that is gone can still be saved', async () => {
  vi.mocked(addNote).mockResolvedValue(ok)
  const { rerender } = render(page())
  await typeUnderSecond()
  rerender(page({ version: 4, blocks: [post.blocks[0]!] }))
  await press('Read the new version')
  const gone = screen.getByRole('region', { name: 'About a part that is gone' })
  expect(within(gone).getByRole('textbox', { name: 'Your note' })).toBe(typed())
  expect(typed()).toHaveProperty('value', 'Half a no')
  await press('Save note')
  expect(addNote).toHaveBeenCalledWith(
    expect.objectContaining({ version: 4, block: post.blocks[1], words: 'Half a no' }),
  )
})

test.each(['published', 'changes', 'draft'] as const)(
  'when it is suddenly "%s", every typed word stays and nothing sends it',
  async (state) => {
    const { rerender } = render(page({}, [note()]))
    await typeUnderSecond()
    const words = screen.getByRole('textbox', { name: 'A few words to the writer' })
    await userEvent.type(words, 'Lovely')
    rerender(page({ version: 4, state }, [note({ canChange: false })]))
    expect(typed()).toHaveProperty('value', 'Half a no')
    expect(words).toHaveProperty('value', 'Lovely')
    expect(document.contains(words)).toBe(true)
    for (const name of ['Save note', 'Ask for changes', 'Add a note to this block'])
      expect(screen.queryByRole('button', { name })).toBeNull()
  },
)

test('"Undo" says when the note does not come back', async () => {
  vi.mocked(removeNote).mockResolvedValue(ok)
  vi.mocked(addNote).mockResolvedValue({ ok: false, problem: 'refused', message: 'Too late.' })
  render(page({}, [note()]))
  await press('Remove')
  await userEvent.click(await screen.findByRole('button', { name: 'Undo' }))
  await screen.findByText('The note is not back. Too late.')
})

test.each(['Publish', 'Ask for changes'])(
  '"%s" waits for a note that is not saved',
  async (name) => {
    vi.mocked(publishPost).mockResolvedValue(ok)
    vi.mocked(askForChanges).mockResolvedValue(ok)
    render(page())
    await typeUnderSecond()
    await press(name)
    await screen.findByText('Save or remove your open note first')
    expect(document.activeElement).toBe(typed())
    expect(publishPost).not.toHaveBeenCalled()
    expect(askForChanges).not.toHaveBeenCalled()

    await press('Cancel')
    await press(name)
    expect(name === 'Publish' ? publishPost : askForChanges).toHaveBeenCalledOnce()
  },
)
