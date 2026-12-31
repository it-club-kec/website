import { refresh as buildPageAgain, revalidateTag, updateTag } from 'next/cache'
import { beforeEach, expect, test, vi } from 'vitest'
import { clearCache, refresh } from './cache'
import { acting } from './db/acting'

vi.mock('next/cache', () => ({ refresh: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn() }))
vi.mock('next/server', () => ({ after: vi.fn() }))
beforeEach(() => void vi.clearAllMocks())

const save = () => {
  clearCache('one', 'two')
  refresh()
}

test('an action of the dashboard clears at once and builds the open page again', () => {
  save()
  expect(vi.mocked(updateTag).mock.calls).toEqual([['one'], ['two']])
  expect(buildPageAgain).toHaveBeenCalledOnce()
  expect(revalidateTag).not.toHaveBeenCalled()
})

test('a tool of an AI clears in the only way that Next allows there', () => {
  acting.run({} as never, save)
  expect(vi.mocked(revalidateTag).mock.calls).toEqual([
    ['one', { expire: 0 }],
    ['two', { expire: 0 }],
  ])
  expect(updateTag).not.toHaveBeenCalled()
  expect(buildPageAgain).not.toHaveBeenCalled()
})
