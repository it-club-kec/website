'use client'

import { formatTime } from '@/lib/time'
import { useSecond } from './use-second'
import { ago, timer } from './words'

/** "12 seconds ago". The HTML from the server says the time instead, because it does not know when it is read. */
export function Ago({ at }: { at: string }) {
  const now = useSecond()
  return <time dateTime={at}>{now ? ago(now - Date.parse(at)) : formatTime(at)}</time>
}

/** 01:24:08 */
export function TimeLeft({ until }: { until: string }) {
  const now = useSecond()
  const left = now ? timer(Date.parse(until) - now) : '--:--:--'
  return <span role="timer">{left}</span>
}

const late = 2 * 60_000

/** How old a board is. A board that stands still says so. */
export function Age({ at }: { at: number }) {
  const now = useSecond()
  if (!now) return null
  const old = now - at
  return (
    <p className="text-muted">
      {old < late
        ? `Updated ${ago(old)}`
        : `No new scores since ${formatTime(new Date(at).toISOString())}. We keep trying.`}
    </p>
  )
}
