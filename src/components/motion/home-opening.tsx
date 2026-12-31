'use client'

import { type ReactNode, useEffect, useState } from 'react'

let seen = false

/** Plays once for as long as people stay on the site. Give the parts inside a class from `opening`. */
export function HomeOpening({ className, children }: { className?: string; children: ReactNode }) {
  const [playing, setPlaying] = useState(!seen)

  useEffect(() => {
    seen = true
    const { dataset } = document.documentElement
    const end = setTimeout(
      () => {
        setPlaying(false)
        delete dataset.first
      },
      'first' in dataset ? 2400 : 1200,
    )
    return () => clearTimeout(end)
  }, [])

  return (
    <div data-opening={playing || undefined} className={className}>
      {children}
    </div>
  )
}
