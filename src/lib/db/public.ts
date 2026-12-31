import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { env } from '../env'
import { fetchInTime } from './in-time'
import type { Database } from './types'

/** Reads what any visitor may read. Safe to use in cached functions, because it knows no person. */
export const publicDb = createClient<Database>(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
  db: { retry: false },
  // Next would keep each answer for the next build, where a removed person would come back.
  global: { fetch: (input, init) => fetchInTime(input, { ...init, cache: 'no-store' }) },
})
