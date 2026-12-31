import 'server-only'
import { siteLink } from '@/lib/links'
import { newAddress } from './new-address'
import { redirects } from './queries'

/**
 * The answer of a route such as /guides/<x>/text.md when the page of <x> is not there. Not `notFound()`: Next
 * keeps that for a year without any name to clear, so the file would stay away after the page came online.
 */
export async function missingFile(page: `/${string}`, file: string) {
  const target = newAddress(await redirects(), page)
  const folder = page.slice(0, page.lastIndexOf('/') + 1)
  if (target?.startsWith(folder)) {
    return new Response(null, {
      status: 307,
      headers: { Location: siteLink(`${target as '/'}/${file}`) },
    })
  }
  return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
}
