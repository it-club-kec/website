import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ActionResult } from '@/lib/action-result'
import { Field } from './field'
import { Form } from './form'
import { HumanCheck } from './human-check'

vi.mock('@/lib/public-env', async (original) => ({
  ...(await original<object>()),
  turnstileSiteKey: 'made-up-key',
}))

// jsdom cannot scroll. New browsers answer with a promise here.
Element.prototype.scrollIntoView = () => Promise.resolve()

type Options = {
  size: string
  callback: (token: string) => void
  'expired-callback': () => void
}
let widget: Options
const turnstile = {
  render: vi.fn((_box: HTMLElement, options: Options) => {
    widget = options
    return 'widget'
  }),
  reset: vi.fn(),
  remove: vi.fn(),
}
const scripts = () => document.querySelectorAll<HTMLScriptElement>('script[src*=turnstile]')
const press = () => userEvent.click(screen.getByRole('button', { name: 'Send' }))
type Send = (input: object, token?: string) => Promise<ActionResult<null>>

function show() {
  const action = vi
    .fn<Send>()
    .mockResolvedValue({ ok: false, problem: 'refused', message: 'The list is closed.' })
  render(
    <Form action={action} submit="Send">
      <Field label="Name" name="name" />
      <HumanCheck />
    </Form>,
  )
  return action
}
const type = () => userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Asha')

beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  vi.stubGlobal('turnstile', turnstile)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

// This one is first, because the script is loaded only once for the whole page.
test('a blocked script does not stop the form, and the next try loads it again', async () => {
  const action = show()
  expect(scripts()).toHaveLength(0)
  await type()
  expect(scripts()).toHaveLength(1)
  await press()
  expect(action).not.toHaveBeenCalled()
  await act(async () => scripts()[0]?.onerror?.(new Event('error')))
  await screen.findByText('The list is closed.')
  expect(action).toHaveBeenCalledExactlyOnceWith({ name: 'Asha' }, undefined)
  expect(scripts()).toHaveLength(0)

  await press()
  expect(scripts()).toHaveLength(1)
  await act(async () => scripts()[0]?.onload?.(new Event('load')))
  await act(async () => widget.callback('late token'))
  await vi.waitFor(() => expect(action).toHaveBeenLastCalledWith({ name: 'Asha' }, 'late token'))
})

test('each token is sent once, and an old one never', async () => {
  const action = show()
  await type()
  await vi.waitFor(() => expect(turnstile.render).toHaveBeenCalledOnce())

  await act(async () => widget.callback('old token'))
  act(() => widget['expired-callback']())
  await press()
  expect(action).not.toHaveBeenCalled()
  await act(async () => widget.callback('first token'))
  await screen.findByText('The list is closed.')
  expect(action).toHaveBeenLastCalledWith({ name: 'Asha' }, 'first token')
  expect(turnstile.reset).toHaveBeenCalledExactlyOnceWith('widget')

  await press()
  expect(action).toHaveBeenCalledOnce()
  await act(async () => widget.callback('second token'))
  await vi.waitFor(() => expect(action).toHaveBeenLastCalledWith({ name: 'Asha' }, 'second token'))
})
