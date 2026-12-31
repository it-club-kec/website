import type { Route } from 'next'
import { siteUrl } from '../public-env'

/** Where to go after login. Only a page of our own dashboard, whatever the address asks for. */
export function dashboardPath(next: unknown): Route {
  const url = typeof next === 'string' ? URL.parse(next, siteUrl) : null
  const isOurs = url?.origin === new URL(siteUrl).origin && /^\/dashboard(\/|$)/.test(url.pathname)
  return isOurs ? (`${url.pathname}${url.search}` as Route) : '/dashboard'
}
