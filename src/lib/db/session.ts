import 'server-only'
import { createServerClient, type CookieMethodsServer } from '@supabase/ssr'
import { isAuthRetryableFetchError, type AuthError } from '@supabase/supabase-js'
import { io } from 'next/cache'
import { cookies } from 'next/headers'
import { cache } from 'react'
import { env } from '../env'
import { visitorAddress } from '../limits'
import { acting } from './acting'
import { fetchForVisitor } from './admin'
import type { Database } from './types'

/** Says that a person ticked "Keep me logged in". Without it the session ends with the browser. */
export const stayCookie = 'stay-logged-in'

type CookieMethods = Required<Pick<CookieMethodsServer, 'getAll' | 'setAll'>>

/** No answer about the person: the login server is away or has too much to do. Nobody is logged out for that. */
export const isBusy = (error: AuthError | null) =>
  error?.status === 429 || isAuthRetryableFetchError(error)

export function clientWithCookies({ getAll, setAll }: CookieMethods, address: string) {
  const send = fetchForVisitor(address)
  let isRenewalBusy = false
  // The library would repeat a failed renewal for half a minute, and forget the session after a 429.
  const fetchAndKeep: typeof fetch = async (input, init) => {
    if (!String(input).includes('grant_type=refresh_token')) return send(input, init)
    const answer = await send(input, init).catch(() => null)
    isRenewalBusy = !answer || answer.status === 429 || answer.status >= 500
    return answer && !isRenewalBusy ? answer : Response.json({}, { status: 429 })
  }

  return createServerClient<Database>(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll,
      setAll: async (list, headers) => {
        if (isRenewalBusy && list.every(({ value }) => !value)) return
        // Next still lists a cookie that was just deleted, with an empty value.
        const stays = (await getAll())?.some(({ name, value }) => name === stayCookie && value)
        const ending = list.map(({ options: { maxAge, ...options }, ...cookie }) => ({
          ...cookie,
          options: maxAge === 0 ? { ...options, maxAge } : options,
        }))
        return setAll(stays ? list : ending, headers)
      },
    },
    db: { retry: false },
    global: { fetch: fetchAndKeep },
    cookieOptions: {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NEXT_PUBLIC_SITE_URL.startsWith('https:'),
      path: '/',
    },
  })
}

/** Works as the logged-in person, or as the AI of one. So the database checks every row again. */
export const sessionDb = async () => acting.getStore()?.db ?? loggedInDb()

const loggedInDb = cache(async () => {
  const store = await cookies()
  // The client reads the clock. This keeps the whole answer for one person out of anything Next prepares.
  await io()
  const cookieMethods: CookieMethods = {
    getAll: () => store.getAll(),
    setAll: (list) => {
      try {
        for (const { name, value, options } of list) store.set(name, value, options)
      } catch {
        // A page cannot write cookies. proxy.ts already renewed the session for this request.
      }
    },
  }
  return clientWithCookies(cookieMethods, await visitorAddress())
})

export type SessionDb = ReturnType<typeof clientWithCookies>
