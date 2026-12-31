'use client'

import { useCallback, useSyncExternalStore } from 'react'
import { Button } from '@/components/button'
import { canShow, type Step } from './step'
import { useTour } from './tour'

function watchPage(changed: () => void) {
  const watcher = new MutationObserver(changed)
  watcher.observe(document.body, { childList: true, subtree: true })
  addEventListener('resize', changed)
  return () => {
    watcher.disconnect()
    removeEventListener('resize', changed)
  }
}

/** The button is gone when nothing on the page can be explained. */
export function PageTour({ steps }: { steps: readonly Step[] }) {
  const { start } = useTour()
  const hasSteps = useSyncExternalStore(
    watchPage,
    useCallback(() => steps.some(canShow), [steps]),
    () => true,
  )
  if (!hasSteps) return null
  return (
    <Button
      variant="ghost"
      size="sm"
      icon="help"
      onClick={() => void start(steps)}
      className="justify-self-start"
      // The words line up with the title. No new class, because public pages load those too.
      style={{ marginInlineStart: '-0.75rem' }}
    >
      How this page works
    </Button>
  )
}
