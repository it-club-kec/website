import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { env } from '../env'
import { visitorAddress } from '../limits'
import { fetchForVisitor } from './admin'
import type { Database } from './types'

/**
 * A new client that keeps its session in memory and forgets it. To check a password without touching the
 * session in the cookies. Never share one: the next request would act as the person before.
 */
export const oneTimeDb = async () =>
  createClient<Database>(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    db: { retry: false },
    global: { fetch: fetchForVisitor(await visitorAddress()) },
  })
