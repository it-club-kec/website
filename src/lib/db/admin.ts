import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { isIP } from 'node:net'
import { env } from '../env'
import { fetchInTime } from './in-time'
import type { Database } from './types'

/** Skips every database rule. docs/SECURITY.md lists the few places that may use it. */
export const adminDb = createClient<Database>(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
  db: { retry: false },
  global: { fetch: fetchInTime },
})

export type AdminDb = typeof adminDb

/**
 * The login server counts tries for each address, and to it all visitors come from ours. It believes another
 * address only together with the secret key. Nothing but the login server gets that key here: the database
 * would skip every rule for it.
 */
export const fetchForVisitor =
  (address: string): typeof fetch =>
  (input, init) => {
    if (!String(input).startsWith(`${env.SUPABASE_URL}/auth/v1/`) || !isIP(address)) {
      return fetchInTime(input, init)
    }
    const headers = new Headers(init?.headers)
    headers.set('apikey', env.SUPABASE_SECRET_KEY)
    headers.set('Sb-Forwarded-For', address)
    // Without a session the library writes the key here too.
    if (headers.get('Authorization') === `Bearer ${env.SUPABASE_PUBLISHABLE_KEY}`) {
      headers.set('Authorization', `Bearer ${env.SUPABASE_SECRET_KEY}`)
    }
    return fetchInTime(input, { ...init, headers })
  }
