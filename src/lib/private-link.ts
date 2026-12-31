'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import type { ActionResult } from './action-result'
import { linkValues } from './link-values'

/**
 * The `key` for the part of a page that works with a private link from an email. Every link starts again.
 * Otherwise the answer about the first link stays on the screen for the next one, which then does nothing.
 */
export function useLinkKey() {
  useEffect(() => {
    // A second link in the same tab changes only the part after "#", and Next does not see that.
    // Coming back from another page changes that part too, but then the answer stays.
    const changed = ({ oldURL, newURL }: HashChangeEvent) => {
      if (new URL(oldURL).pathname === new URL(newURL).pathname) location.reload()
    }
    addEventListener('hashchange', changed)
    return () => removeEventListener('hashchange', changed)
  }, [])
  return useRouter().bfcacheId
}

type Link = ReturnType<typeof linkValues>
/** Makes the action of a `Form` that also sends the private link of this page. */
export function withLink<Data, Input extends Link>(
  action: (values: Input, humanToken?: string) => Promise<ActionResult<Data>>,
) {
  return async (
    values: Omit<Input, keyof Link>,
    humanToken?: string,
  ): Promise<ActionResult<Data>> => {
    const answer = await action({ ...values, ...linkValues(location.hash) } as Input, humanToken)
    if (answer.ok) return answer
    const { problem, fields } = answer
    if (!fields && problem !== 'failed') return answer
    // The usual words speak of fields and of what was typed, and such a page has neither.
    const message = fields
      ? 'This link is not complete. Open it again from our newest email to you.'
      : 'That did not work. Try again in a minute.'
    return { ok: false, problem, message }
  }
}
