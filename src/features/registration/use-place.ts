import { useEffect, useState } from 'react'
import type { ActionResult } from '@/lib/action-result'
import { withLink } from '@/lib/private-link'
import { placeOfLink } from './actions'
import type { Place } from './schema'

type Answer = { data?: Place; message?: string }

const look = withLink(placeOfLink)

/** What the private link of this page opens. Null while the server is asked. */
export function usePlace(): Answer | null {
  const [answer, setAnswer] = useState<Answer | null>(null)
  useEffect(() => {
    const show = (result: ActionResult<Place>) =>
      setAnswer(result.ok ? { data: result.data } : { message: result.message })
    look({}).then(show, () =>
      setAnswer({ message: 'We could not reach the site. Check your internet and try again.' }),
    )
  }, [])
  return answer
}
