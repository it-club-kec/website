import 'server-only'
import type { Account } from '../auth/staff'
import type { Right, Role, WriterFrom } from '../auth/rights'
import { adminDb } from './admin'
import { must } from './must'

/**
 * What only our server may do to the account of somebody else. Before each of them, check the role with
 * `staffAction` and the password. The database checks once more that `admin` is one.
 */
export async function setRole(
  admin: string,
  {
    userId,
    role,
    status,
    name,
    writerFrom,
    rights,
    known,
  }: {
    userId: string
    role: Role | null
    status: Account['status']
    name?: string
    writerFrom?: WriterFrom
    rights?: readonly Right[]
    /** What the page showed. When it is different by now, nothing changes. */
    known?: { role: Role | null; rights: readonly Right[] }
  },
) {
  must(
    await adminDb.rpc('staff_set_role', {
      p_actor: admin,
      p_user: userId,
      p_role: role as string,
      p_status: status,
      p_name: name,
      p_writer_from: writerFrom,
      p_rights: role && rights ? [...rights] : undefined,
      p_known_role: known?.role ?? undefined,
      p_known_rights: known && [...known.rights],
    }),
  )
}

export async function removeApp(admin: string, userId: string) {
  must(await adminDb.rpc('staff_reset_second_step', { p_actor: admin, p_user: userId }))
}

/** Sends the invite. The account has no role yet. */
export async function invite(actor: string, email: string, name: string) {
  must(await adminDb.rpc('staff_check_invite', { p_actor: actor, p_email: email }))
  const { admin } = adminDb.auth
  const { data, error } = await admin.inviteUserByEmail(email, { data: { name } })
  if (error) return { error }
  // Somebody else may have asked for access with this email before. Their password must not open the account.
  const changed = await admin.updateUserById(data.user.id, { password: crypto.randomUUID() })
  return changed.error ? { error: changed.error } : { userId: data.user.id }
}
