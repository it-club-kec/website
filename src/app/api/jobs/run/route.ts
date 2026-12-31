import { env } from '@/lib/env'
import { lookAtRepositories } from '@/lib/jobs/github'
import { sameSecret } from '@/lib/hash'
import { runJobs } from '@/lib/jobs/run'
import { logProblem } from '@/lib/log'

export const maxDuration = 60

/** Called every minute by the scheduler in Postgres. */
export async function POST(request: Request) {
  const given = request.headers.get('authorization') ?? ''
  if (!sameSecret(given, `Bearer ${env.JOBS_SECRET}`)) return new Response('no', { status: 401 })
  try {
    await Promise.all([
      runJobs(),
      lookAtRepositories().catch((error) =>
        logProblem('github.look', { kind: error instanceof Error ? error.name : 'unknown' }),
      ),
    ])
    return new Response('ok')
  } catch (error) {
    logProblem('jobs.run', { kind: error instanceof Error ? error.name : 'unknown' })
    return new Response('no', { status: 500 })
  }
}
