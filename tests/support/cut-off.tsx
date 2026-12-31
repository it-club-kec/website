import { act, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { expect, type Mock } from 'vitest'
import { ToastProvider } from '@/components/toast'

/** The form of a new thing is sent while the connection is cut. It has to stay usable, with its words. */
export async function staysUsable(
  editor: ReactNode,
  action: Mock,
  { type, press }: { type: Record<string, string>; press: string },
) {
  Element.prototype.scrollIntoView = () => Promise.resolve()
  action.mockRejectedValue(new TypeError('Failed to fetch'))
  render(<ToastProvider>{editor}</ToastProvider>)
  const send = () =>
    act(async () => void fireEvent.click(screen.getByRole('button', { name: press })))
  for (const [label, value] of Object.entries(type)) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  }
  await send()
  screen.getByText(/Check your internet and try again/)
  for (const [label, value] of Object.entries(type)) {
    const field = screen.getByLabelText(label)
    expect(field).toHaveProperty('value', value)
    expect(field.closest('[inert]')).toBeNull()
  }
  await send()
  expect(action).toHaveBeenCalledTimes(2)
}
