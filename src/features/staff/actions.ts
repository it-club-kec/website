'use server'

import { refresh } from 'next/cache'
import { checkPassword, stopOn } from '@/features/account/login-server'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { isAdmin, roleRights } from '@/lib/auth/rights'
import { adminOnly } from '@/lib/auth/staff'
import { invite, removeApp, setRole } from '@/lib/db/staff'
import { accountSchema, inviteSchema, resetSchema } from './schema'

/** Enough to approve a whole new team, too few to guess the password on a computer that was left open. */
const limit = { max: 30, seconds: 10 * 60 }

/** Approve, decline, change role and rights, switch off and on again. The database ends the sessions of that person. */
export const setAccount = staffAction({
  name: 'staff.set_account',
  roles: adminOnly,
  input: accountSchema,
  limit,
  run: async ({ values: { password, ...account }, staff }) => {
    await checkPassword(staff, password)
    await setRole(staff.userId, account)
    refresh()
  },
})

export const resetSecondStep = staffAction({
  name: 'staff.reset_second_step',
  roles: adminOnly,
  input: resetSchema,
  limit,
  run: async ({ values: { userId, password }, staff }) => {
    await checkPassword(staff, password)
    await removeApp(staff.userId, userId)
    refresh()
  },
})

export const invitePerson = staffAction({
  name: 'staff.invite',
  roles: adminOnly,
  input: inviteSchema,
  limit,
  run: async ({ values: { email, name, password, ...place }, staff }) => {
    await checkPassword(staff, password)
    // The database refuses this too, but only after the email is on its way.
    const rights = place.rights ?? roleRights[place.role]
    const isBelow = !isAdmin(place.role) && rights.every((right) => staff.rights.includes(right))
    if (staff.role !== 'super_admin' && !isBelow) {
      throw new ActionProblem('refused', 'You cannot give this role or right. Ask a super admin.')
    }
    const { error, userId } = await invite(staff.userId, email, name)
    if (error) {
      const email_exists = new ActionProblem('invalid', undefined, {
        email: 'This email has an account already. You find it on this page.',
      })
      return stopOn(error, { email_exists })
    }
    await setRole(staff.userId, { userId, status: 'active', name, ...place })
    refresh()
  },
})
