import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { cacheLife, cacheTag } from 'next/cache'
import type { ClientKey } from '../ai/clients'
import type { Right, Role, WriterFrom } from '../auth/rights'
import type { Staff } from '../auth/staff'
import { life, tags } from '../cache'
import { keyedHash } from '../hash'
import { env } from '../env'
import { siteUrl } from '../public-env'
import { adminDb } from './admin'
import { fetchInTime } from './in-time'
import { must } from './must'
import type { SessionDb } from './session'
import type { Database } from './types'

/**
 * The connections of AI tools. A key is random and only its hash is saved. The database address and the login
 * server do not know it, so it opens nothing there. The database checks person, second step, rights, time and
 * the switch at every use.
 */
export const aiAddress = `${new URL(siteUrl).origin}/api/mcp`
export const accessSeconds = 15 * 60
/** Tools have to ask for something. What a connection may do is ticked by the person. */
export const aiScope = 'dashboard'

/** `HTTPS://Our.Site/api/mcp` is the same address. */
export const isAiAddress = (address: unknown) =>
  typeof address === 'string' && URL.canParse(address) && new URL(address).href === aiAddress

/** The end of a key shows that we made it. So made-up keys never reach the database, and nobody needs a limit that a whole college shares. */
const endOf = (random: string) => keyedHash('ai-key-end', random).slice(0, 8)
const newKey = () => {
  const random = randomBytes(32).toString('base64url')
  return `kec_${random}${endOf(random)}`
}
export function isOurKey(key: string) {
  const [, random, end] = /^kec_([\w-]{43})([\w-]{8})$/.exec(key) ?? []
  return Boolean(random) && end === endOf(random!)
}
const hashOf = (key: string) => keyedHash('ai-key', key)

async function aiFor() {
  'use cache'
  cacheLife(life.edits)
  cacheTag(tags.site())
  return must(await adminDb.from('site_settings').select('ai_for').single()).ai_for
}
/** For somebody with this role, or for anybody at all. Saves a database call for strangers. The database asks the switch itself again. */
export async function aiIsOn(role?: Role) {
  const who = await aiFor()
  return who === 'everybody' || (who === 'super_admins' && (!role || role === 'super_admin'))
}

/** Call it only after the second step and the password. Gives the code that the tool changes for keys. */
export async function connectAi(
  userId: string,
  /** The login that said yes. When it ended in the meantime, there is no connection. */
  session: string,
  asked: { client: ClientKey; rights: Right[]; redirect: string; challenge: string },
) {
  const code = newKey()
  must(
    await adminDb.rpc('ai_connect', {
      p_actor: userId,
      p_session: session,
      p_client: asked.client,
      p_rights: asked.rights,
      p_resource: aiAddress,
      p_redirect: asked.redirect,
      p_challenge: asked.challenge,
      p_code: hashOf(code),
    }),
  )
  return code
}

/** `proof` comes only with a code, and `redirect` only when the tool sent it. Null when the key is wrong, used, too old or for somebody else. */
export async function newAiKeys(
  key: string,
  client: ClientKey,
  proof?: { redirect?: string; challenge: string },
) {
  const access = newKey()
  const refresh = newKey()
  const isGiven = must(
    await adminDb.rpc('ai_new_keys', {
      p_key: hashOf(key),
      p_client: client,
      p_resource: aiAddress,
      p_access: hashOf(access),
      p_next: hashOf(refresh),
      p_redirect: proof?.redirect,
      p_challenge: proof?.challenge,
    }),
  )
  return isGiven ? { access, refresh } : null
}

export type AiPerson = { userId: string; role: Role; rights: Right[]; client: ClientKey }

/** Who stands behind a key and what it may do now. */
export async function aiPerson(access: string): Promise<AiPerson | null> {
  if (!isOurKey(access)) return null
  const [row] = must(
    await adminDb.rpc('ai_use', {
      p_access: hashOf(access),
      p_resource: aiAddress,
    }),
  )
  if (!row) return null
  return {
    userId: row.user_id,
    role: row.role as Role,
    rights: row.rights as Right[],
    client: row.client as ClientKey,
  }
}

/**
 * For one tool: asks everything again, writes the tool into Activity, and gives a client that works as the AI of
 * this person. The database knows it by a ticket, which ends with `end`: what comes later changes nothing.
 */
export async function startTool(access: string, tool: string) {
  const ticket = randomBytes(32).toString('base64url')
  const hash = createHash('sha256').update(ticket).digest('hex')
  const [row] = must(
    await adminDb.rpc('ai_ticket', {
      p_access: hashOf(access),
      p_resource: aiAddress,
      p_tool: tool,
      p_ticket: hash,
    }),
  )
  if (!row) return null
  const staff: Staff = {
    userId: row.user_id,
    email: '',
    name: row.name,
    role: row.role as Role,
    rights: row.rights as Right[],
    writerFrom: row.writer_from as WriterFrom | null,
    status: 'active',
    hasApp: true,
    secondStep: true,
  }
  const end = async () => void must(await adminDb.rpc('ai_ticket_done', { p_ticket: hash }))
  return { staff, db: clientWithTicket(ticket), end }
}

/** The public key and the ticket, for rows only: no login, no files. */
function clientWithTicket(ticket: string): SessionDb {
  return createClient<Database>(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    db: { retry: false },
    global: {
      headers: { 'x-ai-ticket': ticket },
      fetch: async (input, init) => {
        if (!String(input).startsWith(`${env.SUPABASE_URL}/rest/v1/`)) throw new Error('rows only')
        return fetchInTime(input, { ...init, cache: 'no-store' })
      },
    },
  })
}
