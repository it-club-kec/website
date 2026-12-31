import { setTimeout as wait } from 'node:timers/promises'
import { vi } from 'vitest'
import { adminDb } from '@/lib/db/admin'
import { keyedHash } from '@/lib/hash'
import { limitKeys } from './registrations'
import { sql } from './sql'

// Everything here loads code of the server, so only Vitest can use it. Browser tests use registrations.ts.

/**
 * Docker on a Mac drops some new connections when hundreds open in the same moment. Those requests
 * never reached the database, so only they are repeated. Every other failure still fails the test.
 */
export function openManyConnections() {
  const real = globalThis.fetch
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (...request) => {
    for (let tries = 1; ; tries++) {
      try {
        return await real(...request)
      } catch (error) {
        const cause = error instanceof Error && error.cause instanceof Error ? error.cause : null
        if (tries === 10 || !cause?.message.startsWith('connect ')) throw error
        await wait(50 * tries)
      }
    }
  })
}

/** Stands in for one database function, because the switches of the site belong to everyone. */
export function answerFor(name: string, data: unknown) {
  const real = adminDb.rpc.bind(adminDb)
  const answer = { data, error: null, count: null, status: 200, statusText: 'OK' }
  return vi
    .spyOn(adminDb, 'rpc')
    .mockImplementation(((called: never, ...rest: never[]) =>
      called === name ? Promise.resolve(answer) : real(called, ...rest)) as never)
}

/** As if this many tries were made already, in this window and in the next, so the clock changes nothing. */
export function triedBefore(limit: string, hits: number, seconds: number) {
  const key = keyedHash('limit', limit)
  limitKeys.push(`'${key}'`)
  sql(`insert into private.rate_limits (key, window_start, hits)
    select '${key}', to_timestamp((floor(extract(epoch from now()) / ${seconds}) + n) * ${seconds}), ${hits}
    from generate_series(0, 1) n on conflict (key, window_start) do update set hits = excluded.hits`)
}
