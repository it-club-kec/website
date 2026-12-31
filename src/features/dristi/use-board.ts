'use client'

import { useEffect, useState } from 'react'
import type { BoardName, Boards } from './board'
import { setServerTime } from './use-second'

const pause = 30_000
/** Hundreds of screens open at the start of an event. This keeps them from asking at the same moment. */
const spread = 10_000

/**
 * The board of the page, then a newer one from /api/live. `again` is on while scores move: then it asks every
 * 30 to 40 seconds, but never while the page is hidden. When asking fails the old board stays.
 * `at` is when the board was made, and is empty until the browser asked once.
 */
export function useBoard<Name extends BoardName>(name: Name, first: Boards[Name], again: boolean) {
  const [answer, setAnswer] = useState<{ board: Boards[Name]; at: number | null }>({
    board: first,
    at: null,
  })

  useEffect(() => {
    let left = false
    let request: AbortController | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let askedAt = -Infinity

    async function ask() {
      clearTimeout(timer)
      askedAt = Date.now()
      const own = (request = new AbortController())
      const late = setTimeout(() => own.abort(), 10_000)
      try {
        const response = await fetch(`/api/live/${name}`, {
          signal: own.signal,
          cache: 'no-store',
        })
        if (!response.ok) throw new Error(String(response.status))
        const board = (await response.json()) as Boards[Name]
        if (left) return
        const at = board ? Date.parse(board.at) : Date.now()
        // Our host says how many seconds it kept the answer. The clock of the visitor can be wrong.
        if (board) setServerTime(at + Number(response.headers.get('age') ?? 0) * 1000)
        setAnswer({ board, at })
      } catch {
        // The age of the old board on the page says enough.
      } finally {
        clearTimeout(late)
      }
      plan()
    }
    function plan() {
      clearTimeout(timer)
      if (left || !again || document.hidden) return
      const wait = askedAt + pause + Math.random() * spread - Date.now()
      timer = setTimeout(ask, Math.max(0, wait))
    }

    void ask()
    document.addEventListener('visibilitychange', plan)
    return () => {
      left = true
      request?.abort()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', plan)
    }
  }, [name, again])

  return answer
}
