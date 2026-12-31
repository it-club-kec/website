import 'server-only'
import { headers } from 'next/headers'
import { cache } from 'react'
import { ActionProblem } from '../action-result'
import { acting } from '../db/acting'
import { must } from '../db/must'
import { isBusy, sessionDb } from '../db/session'
import { mustHaveApp, type Right, type Role, type WriterFrom } from './rights'

export { roleNames, type Right, type Role } from './rights'

export type Account = {
  userId: string
  email: string
  name: string
  role: Role | null
  rights: readonly Right[]
  /** Only for the role writer. */
  writerFrom: WriterFrom | null
  status: 'pending' | 'active' | 'disabled'
  /** An authenticator app is set up. */
  hasApp: boolean
  /** Its code was entered in this session. */
  secondStep: boolean
}
export type Staff = Account & { role: Role }

export const currentAccount = async () => acting.getStore()?.staff ?? loggedIn()

/** The auth server confirms the session. Role and rights come from the database on every request. */
const loggedIn = cache(async (): Promise<Account | null> => {
  if ((await headers()).has('x-login-busy')) throw new Error('The login server is busy.')
  const db = await sessionDb()
  const { data: auth, error } = await db.auth.getUser()
  if (isBusy(error)) throw error
  if (!auth.user) return null
  const [level, row] = await Promise.all([
    db.auth.mfa.getAuthenticatorAssuranceLevel(),
    db
      .from('staff_accounts')
      .select('display_name, role, status, rights, writer_from')
      .eq('user_id', auth.user.id)
      .maybeSingle(),
  ])
  const account = must(row)
  if (!account) return null
  return {
    userId: auth.user.id,
    email: auth.user.email ?? '',
    name: account.display_name,
    role: account.role as Role | null,
    rights: account.rights as Right[],
    writerFrom: account.writer_from as WriterFrom | null,
    status: account.status as Account['status'],
    hasApp: auth.user.factors?.some(({ status }) => status === 'verified') ?? false,
    secondStep: level.data?.currentLevel === 'aal2',
  }
})

/** Admins and people who see personal data need an app. Whoever else has one needs its code too. The database asks for the same. */
export const needsSecondStep = ({ role, rights, hasApp, secondStep }: Account) =>
  !secondStep && (hasApp || mustHaveApp(role, rights))

/** People with one of these roles, or with this right. With a list, one of the rights is enough. */
export type Allowed = readonly Role[] | { right: Right | readonly Right[] }

export const isAllowed = ({ role, rights }: Pick<Staff, 'role' | 'rights'>, allowed: Allowed) =>
  'right' in allowed
    ? [allowed.right].flat().some((right) => rights.includes(right))
    : allowed.includes(role)

export async function requireStaff(allowed: Allowed): Promise<Staff> {
  const account = await currentAccount()
  if (!account) throw new ActionProblem('login')
  const { role, status } = account
  if (status !== 'active' || !role) throw new ActionProblem('not_allowed')
  if (needsSecondStep(account)) throw new ActionProblem('second_step')
  const staff = { ...account, role }
  if (!isAllowed(staff, allowed)) throw new ActionProblem('not_allowed')
  return staff
}
export const requireRight = (right: Right) => requireStaff({ right })

export const adminOnly = ['admin', 'super_admin'] as const
export const anyStaff = ['writer', 'lead_writer', 'maintainer', ...adminOnly] as const
