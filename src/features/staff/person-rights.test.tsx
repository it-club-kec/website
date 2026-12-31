import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { ToastProvider } from '@/components/toast'
import { everyRight, mustHaveApp } from '@/lib/auth/rights'
import type { StaffPerson } from './people'
import { PersonRights } from './person-rights'

vi.mock('./actions', () => ({ setAccount: vi.fn(), resetSecondStep: vi.fn() }))

const user = userEvent.setup()
const asha: StaffPerson = {
  ...{ userId: 'a', name: 'Asha', email: 'asha@example.com', askedFor: null },
  ...{ role: 'lead_writer', rights: [], writerFrom: null, status: 'active' },
  ...{ confirmed: true, hasApp: false, lastLogin: null, since: '2026-12-01T00:00:00Z' },
}
const show = (hasApp: boolean) =>
  render(
    <ToastProvider>
      <PersonRights
        viewer={{ userId: 'b', role: 'super_admin', rights: everyRight }}
        person={{ ...asha, hasApp }}
        seen=""
      />
    </ToastProvider>,
  )
const warning = () => screen.queryByText('Asha has no authenticator app yet')

test('a tick that needs the second step warns when the person has no app, and does not block', async () => {
  show(false)
  for (const [index, right] of everyRight.entries()) {
    const box = screen.getAllByRole('checkbox')[index]!
    await user.click(box)
    expect(Boolean(warning()), right).toBe(mustHaveApp('lead_writer', [right]))
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save' }).disabled).toBe(false)
    await user.click(box)
    expect(warning()).toBeNull()
  }
  await user.click(screen.getByRole('radio', { name: /^Maintainer/ }))
  expect(warning()).not.toBeNull()
})

test('nobody is warned about a person who has the app', async () => {
  show(true)
  for (const box of screen.getAllByRole('checkbox')) await user.click(box)
  expect(warning()).toBeNull()
})
