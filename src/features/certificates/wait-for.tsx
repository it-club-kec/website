'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

/** Asks the server again while something is being made. Rests while nobody looks at the page. */
export function WaitFor({ seconds = 5 }: { seconds?: number }) {
  const router = useRouter()
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh()
    }, seconds * 1000)
    return () => clearInterval(timer)
  }, [router, seconds])
  return null
}
