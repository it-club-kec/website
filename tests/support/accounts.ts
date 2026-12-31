import { createClient } from '@supabase/supabase-js'
import { createHmac, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { loadEnvFile } from 'node:process'
import type { Role } from '@/lib/auth/staff'
import { onlyHere, sql, tag } from './sql'

/** Made-up accounts in the local database, for tests of our code and for tests in a browser. */
function authAdmin() {
  if (existsSync('.env.local')) loadEnvFile('.env.local')
  const { SUPABASE_URL = '', SUPABASE_SECRET_KEY = '' } = process.env
  onlyHere(SUPABASE_URL)
  const auth = { persistSession: false, autoRefreshToken: false }
  return createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth }).auth.admin
}

export type Person = { id: string; email: string; password: string }

export function appCode(secret: string) {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const bits = [...secret].map((c) => letters.indexOf(c).toString(2).padStart(5, '0')).join('')
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)))
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)))
  const hash = createHmac('sha1', key).update(counter).digest()
  const offset = (hash[19] ?? 0) & 15
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}

const made: string[] = []

/** For an account that the site made itself. */
export const accountOf = (email: string) => {
  const id = sql(`select id from auth.users where email = '${email}'`)
  if (id) made.push(id)
  return id
}

/** What stands behind "#token=" in our emails, without sending one. */
export async function emailToken(
  type: 'recovery' | 'invite' | 'signup',
  email: string,
  password: string = randomUUID(),
) {
  const { data, error } = await authAdmin().generateLink({ type, email, password })
  if (error) throw error
  if (!made.includes(data.user.id)) made.push(data.user.id)
  return data.properties.hashed_token
}

export async function makePerson(
  role: Role | null,
  status = role ? 'active' : 'pending',
): Promise<Person> {
  const email = `test-${tag()}@example.test`
  const password = randomUUID()
  const { data, error } = await authAdmin().createUser({
    email,
    password,
    email_confirm: true,
  })
  if (error) throw error
  const id = data.user.id
  made.push(id)
  const value = role ? `'${role}'` : 'null'
  sql(
    `update public.staff_accounts set role=${value}, status='${status}', display_name='Test Person' where user_id='${id}'`,
  )
  return { id, email, password }
}

/** The site refuses to lose its last admin or a line of Activity, so these rows go with both rules switched off. */
export function removePeople() {
  if (!made.length) return
  const ids = made.map((id) => `'${id}'`).join(',')
  const answers = made
    .flatMap((id) => [`'access_answer/${id}'`, `'access_answer/${id}/later'`])
    .join(',')
  sql(`begin; set local session_replication_role = replica;
    delete from public.staff_accounts where user_id in (${ids});
    delete from private.activity where actor in (${ids}) or row_id in (${ids}); commit;
    delete from private.email_messages where regexp_replace(message_key, '/1$', '') in (${answers});
    delete from private.jobs where idempotency_key in (${answers});
    delete from auth.users where id in (${ids})`)
  made.length = 0
}
