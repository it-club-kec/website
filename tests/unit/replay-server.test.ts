import { spawnSync } from 'node:child_process'
import { expect, test } from 'vitest'

/** Runs a small command against the saved answers. Port 0 takes any free one. */
const replay = (path: string) =>
  spawnSync(
    'node',
    [
      'tests/replay/server.mjs',
      'replay',
      '--',
      'node',
      '-e',
      `fetch(process.env.SUPABASE_URL + '${path}')`,
    ],
    { env: { ...process.env, REPLAY_PORT: '0' }, encoding: 'utf8' },
  )

test('a saved answer is enough', () => {
  const { status, stderr } = replay(
    '/rest/v1/redirects?select=from_path%2Cto_path&order=from_path.asc&limit=1000',
  )
  expect([status, stderr]).toEqual([0, expect.not.stringContaining('Not recorded')])
})

test('a missing answer fails the run, even when the command was happy', () => {
  const { status, stderr } = replay('/rest/v1/nothing?select=id')
  expect(stderr).toContain('GET /rest/v1/nothing?select=id')
  expect(status).toBe(1)
})
