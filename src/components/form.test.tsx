import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import type { ActionResult } from '@/lib/action-result'
import { ChipGroup } from './choice'
import { Field } from './field'
import { Form, SubmitButton } from './form'
import { TabPanels } from './tab-panels'

// jsdom cannot scroll. New browsers answer with a promise here.
Element.prototype.scrollIntoView = () => Promise.resolve()

type Input = Record<string, unknown>
type Send = (input: Input, humanToken?: string) => Promise<ActionResult<string>>

const worked = { ok: true, data: 'saved' } as const
const field = (label: string) => screen.getByRole('textbox', { name: label })
const press = () => userEvent.click(screen.getByRole('button', { name: 'Send' }))

function show(action: Send, props: { requestId?: boolean; onDone?: (data: string) => void } = {}) {
  render(
    <Form action={action} submit="Send" extra={{}} {...props}>
      <Field label="Name" name="name" required />
      <Field label="Email" name="email" type="email" required />
      <ChipGroup label="Topics" name="topics" options={[{ value: 'code', label: 'Code' }]} />
    </Form>,
  )
}

async function fill() {
  await userEvent.type(field('Name'), 'Asha Example')
  await userEvent.type(field('Email'), 'asha@college.test')
}

test('an empty form is not sent, and focus goes to the first wrong field', async () => {
  const action = vi.fn<Send>()
  show(action)
  await userEvent.type(field('Email'), 'asha')
  await press()

  expect(action).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(field('Name'))
  expect(field('Name').getAttribute('aria-invalid')).toBe('true')
  expect(screen.getByText('Fill this in.').closest('[id]')?.id).toBe(
    field('Name').getAttribute('aria-describedby'),
  )
  expect(screen.getByText(/Write the whole email/)).toBeTruthy()
})

test('the action gets one object and onDone gets the answer', async () => {
  const action = vi.fn<Send>().mockResolvedValue(worked)
  const onDone = vi.fn()
  show(action, { onDone })
  await fill()
  await userEvent.click(screen.getByRole('checkbox', { name: 'Code' }))
  await press()

  expect(action).toHaveBeenCalledExactlyOnceWith(
    { name: 'Asha Example', email: 'asha@college.test', topics: ['code'] },
    undefined,
  )
  await vi.waitFor(() => expect(onDone).toHaveBeenCalledExactlyOnceWith('saved'))
})

test('a refused field gets the error and the focus, and what was typed stays', async () => {
  show(async () => ({
    ok: false,
    problem: 'invalid',
    message: 'Check the marked fields.',
    fields: { email: 'This email is already used.' },
  }))
  await fill()
  await press()

  await screen.findByText('This email is already used.')
  expect(screen.getByRole('alert').textContent).toContain('Check the marked fields.')
  expect(document.activeElement).toBe(field('Email'))
  expect(field('Name')).toHaveProperty('value', 'Asha Example')
  expect(field('Email')).toHaveProperty('value', 'asha@college.test')

  await userEvent.type(field('Email'), 'x')
  expect(screen.queryByText('This email is already used.')).toBeNull()
})

test('a second press while sending does nothing', async () => {
  let finish: (result: ActionResult<string>) => void = () => {}
  const action = vi.fn<Send>(() => new Promise((resolve) => (finish = resolve)))
  const onDone = vi.fn()
  show(action, { onDone })
  await fill()
  await press()
  await userEvent.type(field('Name'), '{Enter}')
  await userEvent.click(screen.getByRole('button'))
  expect(action).toHaveBeenCalledOnce()

  finish(worked)
  await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce())
})

test('nothing is checked or sent again while the first one is on its way', async () => {
  let finish: (result: ActionResult<string>) => void = () => {}
  const action = vi.fn<Send>(() => new Promise((resolve) => (finish = resolve)))
  const onDone = vi.fn()
  show(action, { onDone })
  await fill()
  await press()
  await userEvent.clear(field('Name'))
  fireEvent.submit(field('Name').closest('form') as HTMLFormElement)
  finish(worked)
  await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce())
  expect(action).toHaveBeenCalledOnce()
  expect(screen.queryByText('Fill this in.')).toBeNull()
})

test('the same request ID goes out until something changes', async () => {
  const action = vi.fn<Send>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(worked)
  const onDone = vi.fn()
  const form = (team: number) => (
    <Form action={action} submit="Send" extra={{ team }} onDone={onDone} requestId>
      <Field label="Name" name="name" />
    </Form>
  )
  const { rerender } = render(form(1))
  await userEvent.type(field('Name'), 'Asha')
  await press()
  await screen.findByText(/could not reach the site/)
  await press()
  await vi.waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
  await press()
  await vi.waitFor(() => expect(onDone).toHaveBeenCalledTimes(2))
  await userEvent.type(field('Name'), 'x{Backspace}')
  await press()
  await vi.waitFor(() => expect(onDone).toHaveBeenCalledTimes(3))
  rerender(form(2))
  await press()
  await vi.waitFor(() => expect(onDone).toHaveBeenCalledTimes(4))

  const ids = action.mock.calls.map(([input]) => input.requestId)
  expect(ids[0]).toMatch(/^[\da-f-]{36}$/)
  expect(ids[1]).toBe(ids[0])
  expect(ids[2]).toBe(ids[0])
  expect(new Set(ids).size).toBe(3)
})

test('extra values are sent along', async () => {
  const action = vi.fn<Send>().mockResolvedValue(worked)
  render(
    <Form action={action} submit="Send" extra={{ team: 7 }}>
      <Field label="Name" name="name" />
    </Form>,
  )
  await press()
  await vi.waitFor(() => expect(action).toHaveBeenCalledWith({ name: '', team: 7 }, undefined))
})

const refuse = (fields: Record<string, string>): Send =>
  vi.fn<Send>().mockResolvedValue({
    ok: false,
    problem: 'invalid',
    message: 'Check the marked fields.',
    fields,
  })

test('an error without a field is in the message', async () => {
  show(refuse({ '': 'It ends before it starts.', version: 'The version is missing.' }))
  await fill()
  await press()
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain('It ends before it starts.')
  expect(alert.textContent).toContain('The version is missing.')
  expect(alert.textContent).not.toContain('marked')
})

test('an error finds the field with its full name, then with the first part', async () => {
  render(
    <Form
      action={refuse({
        'links.github': 'Not on GitHub.',
        'links.x': 'Not a link.',
        'topics.0': 'Unknown topic.',
        'topics.1': 'Another one.',
      })}
      submit="Send"
    >
      <Field label="Links" name="links" />
      <Field label="GitHub" name="links.github" />
      <Field label="Topics" name="topics" />
    </Form>,
  )
  await press()
  await screen.findByText('Not on GitHub.')
  const words = (label: string) =>
    document.getElementById(field(label).getAttribute('aria-describedby') ?? '')?.textContent
  expect(words('GitHub')).toBe('Not on GitHub.')
  expect(words('Topics')).toBe('Unknown topic.')
  expect(words('Links')).toBe('Not a link.')
  expect(screen.queryByText('Another one.')).toBeNull()
})

test('a group that needs one choice says so', async () => {
  const action = vi.fn<Send>()
  render(
    <Form action={action} submit="Send">
      <ChipGroup
        label="Topics"
        name="topics"
        options={[{ value: 'code', label: 'Code' }]}
        required
      />
    </Form>,
  )
  await press()
  expect(screen.getByText('Choose at least one.')).toBeTruthy()
  expect(document.activeElement).toBe(screen.getByRole('checkbox', { name: 'Code' }))
  expect(action).not.toHaveBeenCalled()
})

test('a wrong field in a closed tab opens its tab, and the others are named', async () => {
  const action = vi.fn<Send>()
  render(
    <Form action={action} submit="Send">
      <TabPanels
        label="Event"
        tabs={[
          { label: 'Text', panel: <Field label="Title" name="title" /> },
          { label: 'Time', panel: <Field label="Starts" name="startsAt" required /> },
          { label: 'Place', panel: <Field label="Room" name="room" required /> },
        ]}
      />
    </Form>,
  )
  await press()
  expect(screen.getByRole('tab', { name: 'Time' }).getAttribute('aria-selected')).toBe('true')
  expect(document.activeElement).toBe(field('Starts'))
  const alert = screen.getByRole('alert')
  expect(alert.textContent).toContain('Check the marked fields.')
  expect(alert.textContent).toContain('Room: Fill this in.')
  expect(alert.textContent).not.toContain('Starts')

  await userEvent.type(field('Starts'), 'x')
  await userEvent.click(screen.getByRole('tab', { name: 'Place' }))
  await userEvent.type(field('Room'), 'x')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(action).not.toHaveBeenCalled()
})

test('a send button outside a form explains itself', () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  expect(() => render(<SubmitButton>Save</SubmitButton>)).toThrow(/inside a Form/)
  quiet.mockRestore()
})

test('without JavaScript it says why it cannot be sent', () => {
  const html = renderToStaticMarkup(
    <Form action={vi.fn<Send>()} submit="Send">
      <Field label="Name" name="name" />
    </Form>,
  )
  expect(html).toMatch(/<noscript>.*JavaScript.*<\/noscript>/)
})
