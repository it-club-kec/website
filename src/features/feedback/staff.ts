import 'server-only'
import { must } from '@/lib/db/must'
import { sessionDb } from '@/lib/db/session'
import type { Results } from './feedback'

export async function resultsOf(event: number) {
  const db = await sessionDb()
  return must(await db.rpc('feedback_results', { p_event: event })) as Results
}
