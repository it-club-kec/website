'use client'

import { unstable_isUnrecognizedActionError, unstable_rethrow } from 'next/navigation'
import { useState, useTransition } from 'react'
import type { ActionResult } from './action-result'

type Refusal = Extract<ActionResult<never>, { ok: false }>

const failed = (message: string): Refusal => ({ ok: false, problem: 'failed', message })

/** Ignores a second press while the first one is still running, and keeps what was typed. */
export function useAction<Values extends unknown[], Data>(
  action: (...values: Values) => Promise<ActionResult<Data>>,
  onDone?: (data: Data) => void,
  onProblem?: (problem: Refusal) => void,
) {
  const [result, setResult] = useState<ActionResult<Data> | null>(null)
  const [pending, start] = useTransition()

  function run(...values: Values) {
    if (pending) return
    start(async () => {
      const next = await action(...values).catch((error: unknown) => {
        // A redirect arrives as an error, and Next has to see it.
        unstable_rethrow(error)
        // After a new release the server does not know the forms of an open page any more.
        return unstable_isUnrecognizedActionError(error)
          ? failed('This page is old. Load it again.')
          : failed('We could not reach the site. Check your internet and try again.')
      })
      setResult(next)
      if (next.ok) onDone?.(next.data)
      else onProblem?.(next)
    })
  }

  const problem = result?.ok === false ? result : null
  return { run, pending, result, message: problem?.message, fields: problem?.fields ?? {} }
}
