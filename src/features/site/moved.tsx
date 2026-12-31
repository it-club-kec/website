import 'server-only'
import type { Route } from 'next'
import { notFound, redirect } from 'next/navigation'
import { Suspense } from 'react'
import { NotFoundScreen } from '@/components/layout/not-found-screen'
import { newAddress } from './new-address'
import { redirects } from './queries'

/**
 * For a page that found nothing: sends an old address to its new place, or says "not found".
 * The screen is the fallback, because Next leaves the page empty until JavaScript runs when only `notFound()` is called.
 */
export function MovedOrNotFound({ path }: { path: string }) {
  return (
    <Suspense fallback={<NotFoundScreen />}>
      <Answer path={path} />
    </Suspense>
  )
}

async function Answer({ path }: { path: string }) {
  const target = newAddress(await redirects(), path)
  // Not a permanent one: browsers remember that, and an address that moves there and back would never open again.
  if (target) redirect(target as Route)
  return notFound()
}
