import { type NextRequest, NextResponse } from 'next/server'
import { clientWithCookies, isBusy } from '@/lib/db/session'
import { contentSecurityPolicy } from '@/lib/security-headers'

/**
 * Renews the session and sets the policy. It never decides who may enter: pages and actions do. It only
 * saves a visitor without any session the way through an empty page.
 */
export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64')
  const policy = contentSecurityPolicy(nonce)
  const renewed: Parameters<NextResponse['cookies']['set']>[] = []

  const cookies: Parameters<typeof clientWithCookies>[0] = {
    getAll: () => request.cookies.getAll(),
    setAll: (list) => {
      for (const { name, value, options } of list) {
        request.cookies.set(name, value)
        renewed.push([name, value, options])
      }
    },
  }
  const db = clientWithCookies(cookies, request.headers.get('x-real-ip') ?? '')
  const { data: session, error } = await db.auth.getClaims()

  const headers = new Headers(request.headers)
  headers.set('x-nonce', nonce)
  const { pathname, search } = request.nextUrl
  const path = `${pathname}${search}`
  headers.set('x-path', path)
  headers.set('Content-Security-Policy', policy)
  // Otherwise the page waits for the same silence once more.
  if (isBusy(error)) headers.set('x-login-busy', '1')
  else headers.delete('x-login-busy')
  const isLoggedOut = !session && !isBusy(error)
  const mustLogIn = isLoggedOut && request.method === 'GET' && pathname.startsWith('/dashboard')
  const response = mustLogIn
    ? NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(path)}`, request.url))
    : NextResponse.next({ request: { headers } })
  response.headers.set('Content-Security-Policy', policy)
  response.headers.set('Cache-Control', 'private, no-store')
  for (const cookie of renewed) response.cookies.set(...cookie)
  return response
}

// Next reads this at build time, so it cannot use `staffPaths`. A test compares the two.
export const config = {
  matcher: ['/(dashboard|login|sign-up|forgot-password|reset-password)/:path*'],
}
