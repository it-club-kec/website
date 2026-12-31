import { test, vi } from 'vitest'
import { staysUsable } from '../../../tests/support/cut-off'
import { saveNotice } from './notice-actions'
import { NoticeEditor } from './notice-editor'

vi.mock('next/navigation', async (load) => ({
  ...(await load<object>()),
  useRouter: () => ({ replace: vi.fn(), bfcacheId: 'a' }),
}))
vi.mock('./notice-actions', () => ({ saveNotice: vi.fn() }))

test('a new notice can be sent again after the connection was cut', () =>
  staysUsable(
    <NoticeEditor notice={null} status="draft" now="2030-01-01T10:00" />,
    vi.mocked(saveNotice),
    {
      type: { Title: 'Lab closed', Message: 'Back on Sunday.', Until: '2030-01-02T10:00' },
      press: 'Save draft',
    },
  ))
