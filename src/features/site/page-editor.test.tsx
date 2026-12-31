import { test, vi } from 'vitest'
import { staysUsable } from '../../../tests/support/cut-off'
import { savePage } from './page-actions'
import { PageEditor } from './page-editor'

vi.mock('next/navigation', async (load) => ({
  ...(await load<object>()),
  useRouter: () => ({ replace: vi.fn(), bfcacheId: 'a' }),
}))
vi.mock('@/features/media/actions', () => ({ findPictures: vi.fn(), uploadPicture: vi.fn() }))
vi.mock('./page-actions', () => ({ savePage: vi.fn() }))

test('a new page can be sent again after the connection was cut', () =>
  staysUsable(<PageEditor page={null} savedAgo="" />, vi.mocked(savePage), {
    type: { Title: 'House rules' },
    press: 'Save',
  }))
