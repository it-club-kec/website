import { test, vi } from 'vitest'
import { staysUsable } from '../../../tests/support/cut-off'
import { PersonEditor } from './person-editor'
import { savePerson } from './staff-actions'

vi.mock('next/navigation', async (load) => ({
  ...(await load<object>()),
  useRouter: () => ({ replace: vi.fn(), bfcacheId: 'a' }),
}))
vi.mock('./staff-actions', () => ({ savePerson: vi.fn(), savePhoto: vi.fn() }))

test('a new person can be sent again after the connection was cut', () =>
  staysUsable(
    <PersonEditor person={null} years={[]} known={{ titles: [], groups: [] }} />,
    vi.mocked(savePerson),
    { type: { Name: 'Test Person', Quote: 'Hello' }, press: 'Add to the team' },
  ))
