import { afterEach, expect, test, vi } from 'vitest'
import { makePerson } from '../support/accounts'

afterEach(() => vi.unstubAllEnvs())

test('made-up accounts are never made on another computer', async () => {
  const send = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('fetch failed'))
  vi.stubEnv('SUPABASE_URL', 'https://club.example')
  await expect(makePerson('writer')).rejects.toThrow(/local/)
  expect(send).not.toHaveBeenCalled()
})
