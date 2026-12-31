'use client'

import { useEffect, useState } from 'react'

/**
 * The time, for everything that changes with the clock. It starts as `madeAt` (see lib/made-at), then moves
 * exactly at each of `moments`, and once a minute for words such as "3 hours left".
 * The minute also helps after sleep: a computer that wakes up lets a long timer end far too late.
 */
export function useNow(madeAt: number, moments: number[] = []) {
  const [now, setNow] = useState(madeAt)
  const all = moments.join()
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    // A clock that says it is before `madeAt` is wrong, and would hide a sign-up that is open.
    const behind = Math.max(0, madeAt - Date.now())
    const tick = () => {
      const time = Date.now() + behind
      const waits = all.split(',').map((moment) => Number(moment) - time)
      setNow(time)
      timer = setTimeout(tick, Math.min(60_000, ...waits.filter((wait) => wait > 0)))
    }
    tick()
    return () => clearTimeout(timer)
  }, [all, madeAt])
  return now
}
