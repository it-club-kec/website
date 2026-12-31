import { expect, test, vi } from 'vitest'
import { missingFile } from './missing-file'

vi.mock('./queries', () => ({
  redirects: async () => [
    { from: '/guides/old', to: '/guides/new' },
    { from: '/guides/gone', to: '/events' },
  ],
}))

test('the file of an old address leads to the file of the new one', async () => {
  const answer = await missingFile('/guides/old', 'text.md')
  expect(answer.status).toBe(307)
  expect(answer.headers.get('location')).toMatch(/^https?:\/\/[^/]+\/guides\/new\/text\.md$/)
})

test('without a new page of the same kind it is not found, and nobody keeps that answer', async () => {
  for (const page of ['/guides/gone', '/guides/never'] as const) {
    const answer = await missingFile(page, 'text.md')
    expect(answer.status).toBe(404)
    expect(answer.headers.get('cache-control')).toBe('no-store')
  }
})
