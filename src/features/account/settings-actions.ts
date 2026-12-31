'use server'

import { refresh } from 'next/cache'
import { staffAction } from '@/lib/action'
import { anyStaff } from '@/lib/auth/staff'
import { must } from '@/lib/db/must'
import { enterCode, logInAgain, noCode, passwordProblems, stopOn } from './login-server'
import { changePasswordSchema, nameSchema } from './schema'

export const changeName = staffAction({
  name: 'account.name',
  roles: anyStaff,
  input: nameSchema,
  run: async ({ values: { name }, staff, db }) => {
    must(
      await db
        .from('staff_accounts')
        .update({ display_name: name })
        .eq('user_id', staff.userId)
        .select('user_id')
        .single(),
    )
    refresh()
  },
})

/**
 * A new session with the old password changes it, because the login server wants a code by email from a session
 * that is older than a day. The change ends all other sessions, so the new one takes the place of ours.
 */
export const changePassword = staffAction({
  name: 'account.password',
  roles: anyStaff,
  input: changePasswordSchema,
  limit: { max: 5, seconds: 5 * 60 },
  run: async ({ values: { current, password, code }, staff, db }) => {
    if (staff.hasApp && !code) throw noCode()
    const { auth } = await logInAgain(staff.email, current, 'current')
    try {
      if (code) await enterCode({ auth }, code)
      const { error } = await auth.updateUser({ password, current_password: current })
      stopOn(error, passwordProblems())
    } catch (error) {
      await auth.signOut({ scope: 'local' })
      throw error
    }
    const { data } = await auth.getSession()
    if (!data.session) throw new Error('no session after the change')
    stopOn((await db.auth.setSession(data.session)).error, {})
  },
})
