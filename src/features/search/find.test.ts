import { beforeEach, expect, test, vi } from 'vitest'
import { DatabaseError } from '@/lib/db/must'
import { withinLimits } from '@/lib/limits'
import { find } from './find'
import { searchSite } from './queries'

vi.mock('next/server', () => ({ connection: async () => {} }))
vi.mock('@/lib/limits', () => ({ withinLimits: vi.fn(), visitorAddress: async () => '192.0.2.1' }))
vi.mock('./queries', () => ({ searchSite: vi.fn() }))

const log = vi.spyOn(console, 'error').mockImplementation(() => {})

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(withinLimits).mockResolvedValue(true)
  vi.mocked(searchSite).mockResolvedValue([])
})

test.each([
  ['', 'nothing-typed'],
  [' \n ', 'nothing-typed'],
  [' a ', 'one-letter'],
])('%j asks the database nothing', async (typed, answer) => {
  expect(await find(typed)).toBe(answer)
  expect(withinLimits).not.toHaveBeenCalled()
  expect(searchSite).not.toHaveBeenCalled()
})

test('sixty searches in a minute for each address', async () => {
  await find('python')
  expect(withinLimits).toHaveBeenCalledWith([{ key: 'search:192.0.2.1', max: 60, seconds: 60 }])
})

test('one visitor too many times is not searched', async () => {
  vi.mocked(withinLimits).mockResolvedValue(false)
  expect(await find('python')).toBe('too-many')
  expect(searchSite).not.toHaveBeenCalled()
})

test.each([
  new DatabaseError({ code: '57014', message: 'timeout while looking for my secret' }),
  new TypeError('my secret'),
])('a problem is logged without the words: %s', async (error) => {
  vi.mocked(searchSite).mockRejectedValue(error)
  expect(await find('my secret')).toBe('broken')
  expect(log).toHaveBeenCalledOnce()
  expect(JSON.stringify(log.mock.calls)).not.toContain('secret')
})
