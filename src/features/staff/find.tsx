'use server'

import { staffAction } from '@/lib/action'
import { adminOnly } from '@/lib/auth/staff'
import { findLimit, findSchema } from '@/lib/search-schema'
import { AccountList } from './account-list'
import { atOnce, staffPeople } from './people'

export const findInAccounts = staffAction({
  name: 'staff.find',
  roles: adminOnly,
  input: findSchema,
  limit: findLimit,
  run: async ({ values: { words }, staff }) => {
    const { people, total } = await staffPeople('accounts', 0, atOnce, words)
    return { words, found: total, list: <AccountList people={people} viewer={staff} /> }
  },
})
