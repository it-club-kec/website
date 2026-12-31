'use client'

import type { ReactNode } from 'react'
import { cx } from '@/lib/cx'
import motion from './motion.module.css'

let watcher: IntersectionObserver | undefined

/** Only a section that is still below the screen waits, so nothing people already see can disappear. */
function watch(section: HTMLDivElement | null) {
  if (!section || section.dataset.reveal || !('IntersectionObserver' in window)) return
  if (section.getBoundingClientRect().top < window.innerHeight) return
  watcher ??= new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue
      target.setAttribute('data-reveal', 'done')
      watcher?.unobserve(target)
    }
  })
  section.dataset.reveal = 'wait'
  watcher.observe(section)
  return () => {
    // The page went away, or React runs this twice in development. A section nobody saw starts again.
    if (section.dataset.reveal === 'wait') delete section.dataset.reveal
    watcher?.unobserve(section)
  }
}

/** Rises and fades in once. Put it around a section, never around the first screen. */
export function Reveal({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div ref={watch} className={cx(motion.reveal, className)}>
      {children}
    </div>
  )
}
