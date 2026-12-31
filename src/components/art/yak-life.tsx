'use client'

import { useEffect } from 'react'

/** Brings the yaks to life. Its code comes when the page is done, or when somebody points at something. */
export function YakLife() {
  useEffect(() => {
    let stop: (() => void) | undefined
    let isGone = false
    const start = () => {
      forget()
      import('./yak-moves').then(
        ({ startYaks }) => {
          if (!isGone) stop = startYaks()
        },
        () => {},
      )
    }
    const timer = setTimeout(start, 2_000)
    const forget = () => {
      clearTimeout(timer)
      removeEventListener('pointerover', start)
    }
    addEventListener('pointerover', start, { passive: true })
    return () => {
      isGone = true
      forget()
      stop?.()
    }
  }, [])
  return null
}
