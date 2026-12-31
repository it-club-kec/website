'use server'

import { refresh } from 'next/cache'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { clearCache, tags } from '@/lib/cache'
import { DatabaseError, must } from '@/lib/db/must'
import { stateSchema } from './state-schema'

/** What visitors see on /dristi. Gives the new versions, for the next save of the same form. */
export const saveState = staffAction({
  name: 'dristi.state',
  right: 'scores',
  input: stateSchema,
  run: async ({ values, db }) => {
    const planned = values.state === 'unsure' ? null : values
    try {
      const [nextVersion, version] = must(
        await db.rpc('dristi_state_set', {
          ...{ p_state: values.state, p_next_version: values.nextVersion },
          ...{ p_festival: planned?.festival ?? null, p_version: planned?.version ?? null },
          p: values,
        }),
      )
      clearCache(tags.dristi(), tags.opening())
      refresh()
      return { nextVersion: nextVersion!, version: planned ? version! : null }
    } catch (error) {
      if (!(error instanceof DatabaseError)) throw error
      if (error.message === 'changed') throw new ActionProblem('changed')
      if (error.message !== 'wrong_kind') throw error
      throw new ActionProblem(
        'refused',
        'This festival is not there any more. Load the page again.',
      )
    }
  },
})
