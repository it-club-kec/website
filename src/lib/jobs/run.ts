import 'server-only'
import { adminDb } from '../db/admin'
import { DatabaseError, must } from '../db/must'
import { sendingWay, type Outcome } from '../email/send'
import { logProblem } from '../log'
import { handlers } from './handlers'

type Job = {
  id: number
  kind: string
  payload: unknown
  attempts: number
  lock_token: string
  way: string
}

/** The database stops after this many, see jobs_finish. */
const tries = 3
/** One job at its slowest: an email service that takes 10 seconds, and a few database calls. */
const slowestJobMs = 12_000
/** Longer than the route may run, so nobody else can take a job that is still being worked on. */
const lockSeconds = 120

/** These use no try, or need none. */
const waits = new Set<string>(['done', 'quota', 'later', 'soon'])

/** The database lets it wait for a day: SQL often arrives before the code that knows its jobs. */
const noHandler = {
  result: 'no_handler',
  note: 'Nothing on the site knows this kind of job.',
} as const

async function work({ kind, payload, attempts, way }: Job): Promise<Outcome | typeof noHandler> {
  const handle = Object.hasOwn(handlers, kind) ? handlers[kind] : undefined
  if (!handle) return noHandler
  try {
    return await sendingWay.run(way === 'gmail' ? 'gmail' : 'resend', () =>
      handle(payload, attempts >= tries),
    )
  } catch (error) {
    // The message of an error can repeat what a person typed. Its name and code cannot.
    const code = error instanceof DatabaseError ? error.code : ''
    const name = error instanceof Error ? error.name : 'unknown'
    return { result: 'retry', note: `Stopped by an error: ${name} ${code}`.trim() }
  }
}

/**
 * Works until the queue is empty or the time is nearly over. It takes one job at a time, because
 * taking a job uses one of its tries: whoever waits behind a slow job must not pay for it.
 */
export async function runJobs({ seconds = 50, most = 500 } = {}) {
  const end = Date.now() + seconds * 1000
  for (const { kind, state } of must(await adminDb.rpc('jobs_recover'))) {
    logProblem(`job.${kind}`, { result: state, note: 'The worker stopped before it finished.' })
  }
  let finished = 0
  const told = new Set<string>()
  while (finished < most && Date.now() + slowestJobMs <= end) {
    const [job] = must(await adminDb.rpc('jobs_claim', { p_limit: 1, p_seconds: lockSeconds }))
    if (!job) break
    const outcome = await work(job)
    const { result, note = '' } = outcome
    must(
      await adminDb.rpc('jobs_finish', {
        p_id: job.id,
        p_token: job.lock_token,
        p_result: result,
        p_error: note || undefined,
      }),
    )
    finished += 1
    const isGivenUp = result === 'failed' || result === 'unknown' || job.attempts >= tries
    const once = outcome.result === 'no_handler' ? job.kind : outcome.isForAll ? note : undefined
    if (once ? !told.has(once) : isGivenUp && !waits.has(outcome.result)) {
      logProblem(`job.${job.kind}`, { result, note })
    }
    if (once) told.add(once)
  }
  return finished
}
