import type { ActionResult } from '@/lib/action-result'
import type { Guest, Scan } from './guest'
import type { Sent } from './schema'

const patience = 15_000

/** Answers with `null` when the site does not. */
export async function sendScans(event: number, scans: Scan[]) {
  const body: Sent = { event, scans }
  try {
    const answer = await fetch(`/dashboard/events/${event}/check-in/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(patience),
    })
    if (!answer.ok) return null
    return (await answer.json()) as ActionResult<{ guests: Guest[]; lost: string[] }>
  } catch {
    return null
  }
}
