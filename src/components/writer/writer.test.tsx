import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import type { ActionResult } from '@/lib/action-result'
import type { Block } from '@/lib/blocks'
import { Form } from '../form'
import { ToastProvider } from '../toast'
import { Writer } from './writer'

vi.mock('@/features/media/actions', () => ({ findPictures: vi.fn(), uploadPicture: vi.fn() }))

// jsdom has no popovers and no scrolling.
Element.prototype.scrollIntoView = () => Promise.resolve()
HTMLElement.prototype.hidePopover = () => {}
HTMLElement.prototype.showPopover = () => {}

const picture = {
  id: 7,
  src: '/lab.webp',
  small: '/lab-small.webp',
  width: 800,
  height: 600,
  alt: 'A lab',
}
const start: Block[] = [
  { id: 1, type: 'heading', text: 'First' },
  { id: 2, type: 'text', text: [{ text: 'Hello ' }, { text: 'you', bold: true }] },
  { id: 3, type: 'image', mediaId: 7, caption: '' },
]
type Input = { blocks: string }
const action = vi.fn<(input: Input) => Promise<ActionResult<null>>>()
beforeEach(() => {
  action.mockReset()
  action.mockResolvedValue({ ok: true, data: null })
})

const page = (blocks = start, preview = false) => (
  <ToastProvider>
    <Form action={action} submit="Save">
      <Writer
        label="Text"
        name="blocks"
        blocks={blocks}
        pictures={[picture]}
        preview={preview}
        steps
      />
    </Form>
  </ToastProvider>
)
async function sent() {
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  const input = action.mock.lastCall![0]
  expect(Object.keys(input)).toEqual(['blocks'])
  return JSON.parse(input.blocks) as Block[]
}

test('what was not touched is sent as it was', async () => {
  render(page())
  expect(await sent()).toEqual(start)
})

test('the preview is the page itself, and writing goes on after it', async () => {
  const { rerender } = render(page())
  rerender(page(start, true))
  expect(screen.getByRole('heading', { name: '1. First' })).toBeTruthy()
  expect(screen.getByRole('img', { name: 'A lab' })).toBeTruthy()
  expect(screen.queryByRole('textbox')).toBeNull()
  rerender(page())
  expect(screen.getByRole('textbox', { name: 'Text' }).textContent).toContain('Hello you')
  expect(await sent()).toEqual(start)
})

test('an error of the server stands at its block', async () => {
  action.mockResolvedValue({
    ok: false,
    problem: 'invalid',
    message: 'Check the marked fields.',
    fields: { 'blocks.1.answer': 'Fill this in.' },
  })
  const question: Block = { id: 9, type: 'question', question: 'Who can come?', answer: '' }
  render(page([start[0]!, question]))
  await sent()
  await within(screen.getByRole('textbox', { name: 'Text' })).findByText('Fill this in.')
  expect(screen.getAllByText('Fill this in.')).toHaveLength(1)
})

test('a picture that is gone says so, and saving does not lose the block', async () => {
  const gone: Block[] = [{ id: 1, type: 'image', mediaId: 9, caption: 'Our lab' }]
  render(page(gone))
  expect(screen.getByText(/We cannot find this picture/)).toBeTruthy()
  expect(await sent()).toEqual(gone)
})
