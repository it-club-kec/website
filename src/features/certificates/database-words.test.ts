import { expect, it, vi } from 'vitest'
import { inWords } from './database-words'

const answer = (error: { code: string; message: string } | null) =>
  ({ data: error ? null : 'saved', error }) as never
const deadlock = answer({ code: '40P01', message: 'deadlock detected' })

it('asks once more when somebody else was in the way', async () => {
  const ask = vi.fn().mockResolvedValueOnce(deadlock).mockResolvedValue(answer(null))
  expect(await inWords(ask)).toBe('saved')
  expect(ask).toHaveBeenCalledTimes(2)
})

it('asks no third time, and never again after another error', async () => {
  const blocked = vi.fn().mockResolvedValue(deadlock)
  await expect(inWords(blocked)).rejects.toThrow('deadlock detected')
  expect(blocked).toHaveBeenCalledTimes(2)
  const closed = vi.fn().mockResolvedValue(answer({ code: 'P0001', message: 'batch_is_closed' }))
  await expect(inWords(closed)).rejects.toThrow('These certificates are made already.')
  expect(closed).toHaveBeenCalledTimes(1)
})
