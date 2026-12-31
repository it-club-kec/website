import 'server-only'
import { setTimeout as wait } from 'node:timers/promises'

/**
 * For rows, files and the login server. Without a limit a silent one holds its page or its job
 * for minutes. A call that takes a `signal` can set its own limit, 10 seconds at most. Uploads take none.
 *
 * A read that breaks at once is asked once more, inside the same limit. The library would repeat it three
 * times with a new limit each, so its clients get `db: { retry: false }`.
 */
export const fetchInTime: typeof fetch = async (input, init) => {
  const signal = init?.signal ?? AbortSignal.timeout(8_000)
  const ask = () => fetch(input, { ...init, signal })
  if (init?.method && !['GET', 'HEAD'].includes(init.method)) return ask()

  const answer = await ask().catch((error: unknown) => {
    if (signal.aborted) throw error
  })
  if (answer && answer.status !== 503) return answer
  await wait(500)
  return ask()
}
