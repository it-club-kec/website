import 'server-only'
import type { Right, Role, WriterFrom } from '@/lib/auth/rights'
import type { Account } from '@/lib/auth/staff'
import { must } from '@/lib/db/must'
import { sessionDb } from '@/lib/db/session'
import type { Database } from '@/lib/db/types'

export type StaffPerson = {
  userId: string
  name: string
  email: string
  askedFor: 'writer' | 'maintainer' | null
  role: Role | null
  rights: readonly Right[]
  writerFrom: WriterFrom | null
  status: Account['status']
  confirmed: boolean
  hasApp: boolean
  lastLogin: string | null
  since: string
}

export const atOnce = 50

/**
 * A part of the people with an account, and how many there are. The database gives it to admins only.
 * `accounts` are approved or switched off, `asking` wait for an answer (the first one first), and
 * `unconfirmed` did not open our email yet.
 */
export async function staffPeople(
  group: 'accounts' | 'asking' | 'unconfirmed',
  skip = 0,
  limit = atOnce,
  words = '',
): Promise<{ people: StaffPerson[]; total: number }> {
  const db = await sessionDb()
  const rows = must(
    await db.rpc('staff_list', { p_group: group, p_skip: skip, p_limit: limit, p_search: words }),
  )
  return { people: rows.map(personOf), total: rows[0]?.total ?? 0 }
}

export async function staffPerson(userId: string): Promise<StaffPerson | undefined> {
  const db = await sessionDb()
  return must(await db.rpc('staff_list', { p_user: userId })).map(personOf)[0]
}

function personOf(row: Database['public']['Functions']['staff_list']['Returns'][number]) {
  return {
    userId: row.user_id,
    name: row.name || 'No name',
    email: row.email,
    askedFor: row.asked_for as StaffPerson['askedFor'],
    role: row.role as Role | null,
    rights: row.rights as Right[],
    writerFrom: row.writer_from as WriterFrom | null,
    status: row.status as Account['status'],
    confirmed: row.confirmed,
    hasApp: row.second_step,
    lastLogin: row.last_login as string | null,
    since: row.created_at,
  }
}
