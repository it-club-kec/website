'use client'

import { type MouseEvent, useEffect, useRef, useState } from 'react'
import { Icon } from '@/components/icon'
import { cx } from '@/lib/cx'
import motion from './motion.module.css'

/** `to` is the id of the next section. It leaves as soon as people scroll. */
export function ScrollCue({ to }: { to: string }) {
  const cue = useRef<HTMLAnchorElement>(null)
  const [moving, setMoving] = useState(true)

  useEffect(() => {
    // 80 px is where `leave` in motion.module.css ends.
    const check = () => {
      const below = (cue.current?.getBoundingClientRect().top ?? 0) > innerHeight
      setMoving(scrollY < 80 && !below)
    }
    check()
    addEventListener('scroll', check, { passive: true })
    return () => removeEventListener('scroll', check)
  }, [])

  function glide(event: MouseEvent) {
    const section = document.getElementById(to)
    if (!section || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    event.preventDefault()
    section.scrollIntoView({ behavior: 'smooth' })
    section.tabIndex = -1
    section.focus({ preventScroll: true })
  }

  return (
    <a
      ref={cue}
      href={`#${to}`}
      onClick={glide}
      className={cx(
        'inline-flex items-center gap-3 type-label-md text-muted transition-[color] duration-hover hover:text-default',
        motion.leave,
      )}
    >
      <span className="flex h-12 w-8 justify-center border-[1.5px] border-control pt-2">
        {/* On the icon itself the browser would work out its style 60 times a second. */}
        <span className={moving ? motion.bounce : undefined}>
          <Icon name="arrow-downward" />
        </span>
      </span>
      Scroll to explore
    </a>
  )
}
