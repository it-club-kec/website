import 'server-only'
import { headers } from 'next/headers'
import { adminDb } from './db/admin'
import { must } from './db/must'
import { keyedHash } from './hash'

export type Limit = { key: string; max: number; seconds: number }

/** Counts one try for each limit. Gives the broken one that takes longest to end, or null. */
export async function brokenLimit(limits: Limit[]): Promise<Limit | null> {
  const answers = await Promise.all(
    limits.map(async (limit) => {
      const { key, max, seconds } = limit
      const isKept = must(
        await adminDb.rpc('rate_limit_ok', {
          p_key: keyedHash('limit', key),
          p_limit: max,
          p_seconds: seconds,
        }),
      )
      return isKept ? [] : [limit]
    }),
  )
  return answers.flat().sort((a, b) => b.seconds - a.seconds)[0] ?? null
}

export const withinLimits = async (limits: Limit[]) => !(await brokenLimit(limits))

/** Vercel sets x-real-ip itself, so a visitor cannot choose it. */
export async function visitorAddress() {
  return (await headers()).get('x-real-ip') ?? 'local'
}
