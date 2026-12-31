'use server'

import { refresh } from 'next/cache'
import { checkPassword } from '@/features/account/login-server'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { clientById } from '@/lib/ai/clients'
import { anyStaff } from '@/lib/auth/staff'
import { connectAi } from '@/lib/db/ai'
import { must } from '@/lib/db/must'
import { wayBack } from './asked'
import { connectSchema, disconnectSchema } from './schema'

/** Gives the address of the tool with a code in it. The code works once, for two minutes, for this tool. */
export const connectTool = staffAction({
  name: 'ai.connect',
  roles: anyStaff,
  input: connectSchema,
  limit: { max: 5, seconds: 5 * 60 },
  run: async ({ values: { asked, rights, password }, staff, db }) => {
    if (!staff.secondStep) throw new ActionProblem('second_step')
    await checkPassword(staff, password)
    const { redirect, challenge } = asked
    const client = clientById(asked.client)!.key
    const session = (await db.auth.getClaims()).data?.claims.session_id
    if (!session) throw new ActionProblem('login')
    const code = await connectAi(staff.userId, session, { client, rights, redirect, challenge })
    return { address: wayBack(asked, { code }) }
  },
})

/** Their own, and for admins every one. The database asks who it is. */
export const disconnectTool = staffAction({
  name: 'ai.disconnect',
  roles: anyStaff,
  input: disconnectSchema,
  run: async ({ values: { id }, db }) => {
    must(await db.rpc('ai_disconnect', { p_id: id }))
    refresh()
  },
})
