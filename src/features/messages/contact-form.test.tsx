import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { sendMessage } from './actions'
import { ContactForm } from './contact-form'

vi.mock('./actions', () => ({ sendMessage: vi.fn() }))

test('"Write another one" gives an empty form with the focus in its first field', async () => {
  vi.mocked(sendMessage).mockResolvedValue({ ok: true, data: { result: 'sent' } })
  render(<ContactForm topics={[{ value: 'question', label: 'A question' }]} />)
  expect(document.activeElement).toBe(document.body)
  await userEvent.type(screen.getByLabelText('Your name'), 'Test Person')
  await userEvent.type(screen.getByLabelText('Email'), 'test@example.test')
  await userEvent.selectOptions(screen.getByLabelText('What is it about?'), 'question')
  await userEvent.type(screen.getByLabelText('Message'), 'Hello')
  await userEvent.click(screen.getByRole('button', { name: 'Send message' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Write another one' }))
  const name = screen.getByLabelText<HTMLInputElement>('Your name')
  expect(document.activeElement).toBe(name)
  expect(name.value).toBe('')
})
