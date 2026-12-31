import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { ToastProvider } from '@/components/toast'
import { RemovePerson } from './remove-person'
import { takeDown } from './staff-actions'

vi.mock('next/navigation', async (load) => ({
  ...(await load<object>()),
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock('./staff-actions', () => ({ takeDown: vi.fn() }))

HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
HTMLDialogElement.prototype.close = () => {}
Element.prototype.scrollIntoView = () => Promise.resolve()

test('Enter on a choice removes nobody, the button does', async () => {
  vi.mocked(takeDown).mockResolvedValue({ ok: false, problem: 'failed', message: 'No' })
  render(
    <ToastProvider>
      <RemovePerson id={1} name="Test Person" hasPhoto isOld alsoIn={[]} open onClose={() => {}} />
    </ToastProvider>,
  )
  act(() => screen.getByRole('radio', { name: /whole person/ }).focus())
  await userEvent.keyboard('{Enter}')
  expect(takeDown).not.toHaveBeenCalled()
  expect(screen.getByRole('link', { name: 'open Media' }).getAttribute('href')).toBe(
    '/dashboard/media',
  )
  await userEvent.click(screen.getByRole('button', { name: 'Remove now' }))
  expect(takeDown).toHaveBeenCalledOnce()
})
