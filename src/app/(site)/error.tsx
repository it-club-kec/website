'use client'

import { useSyncExternalStore } from 'react'
import { Button, ButtonLink } from '@/components/button'
import { ErrorScreen } from '@/components/layout/error-screen'
import { pages } from '@/components/layout/nav'

function watchConnection(changed: () => void) {
  addEventListener('online', changed)
  addEventListener('offline', changed)
  return () => {
    removeEventListener('online', changed)
    removeEventListener('offline', changed)
  }
}

export default function SiteError({ retry }: { error: unknown; retry: () => void }) {
  const online = useSyncExternalStore(
    watchConnection,
    () => navigator.onLine,
    () => true,
  )
  return (
    <ErrorScreen kind={online ? 'broken' : 'offline'}>
      <Button iconAfter="arrow-forward" onClick={() => retry()}>
        Try again
      </Button>
      <ButtonLink href={pages.home.href} variant="secondary">
        Go home
      </ButtonLink>
    </ErrorScreen>
  )
}
