'use server'

import { FocusKeeper } from '@/components/dashboard/focus-keeper'
import { staffAction } from '@/lib/action'
import { findLimit, findSchema } from '@/lib/search-schema'
import { AnsweredList, usualWords } from './answered-list'
import { RequestList } from './request-list'
import { findRequests, findWaiting } from './staff'
import { WaitingTable } from './waiting-table'

export const findInRequests = staffAction({
  name: 'joining.find',
  right: 'inbox',
  input: findSchema,
  limit: findLimit,
  run: async ({ values: { words } }) => {
    const { requests, answered, found } = await findRequests(words)
    const list = (
      <>
        <FocusKeeper label="Requests to join" className="grid grid-cols-1 gap-6 empty:hidden">
          <RequestList requests={requests} usual={usualWords} />
        </FocusKeeper>
        {answered.length > 0 && <AnsweredList people={answered} />}
      </>
    )
    return { words, found, list }
  },
})

export const findInWaiting = staffAction({
  name: 'joining.find_waiting',
  right: 'inbox',
  input: findSchema,
  limit: findLimit,
  run: async ({ values: { words } }) => {
    const { people, found } = await findWaiting(words)
    return { words, found, list: <WaitingTable people={people} /> }
  },
})
