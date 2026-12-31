'use client'

import { useEffect, useRef, type ReactNode } from 'react'

/**
 * Around a list whose lines disappear when their work is done. The focus then goes to the list
 * instead of the top of the page, so a person with a keyboard goes on where they were.
 */
export function FocusKeeper({
  label,
  id,
  className,
  children,
}: {
  label: string
  id?: string
  className?: string
  children: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = box.current
    if (!element) return
    let wasInside = false
    const isInside = (target: EventTarget | null) =>
      target instanceof Node && element.contains(target)
    const moved = (event: Event) => {
      wasInside = isInside(event.target)
    }
    // After the dialog had its own chance to give the focus back.
    const look = () =>
      setTimeout(() => {
        const now = document.activeElement
        if (wasInside && (!now || now === document.body)) element.focus({ preventScroll: true })
      })
    const watcher = new MutationObserver(look)
    watcher.observe(element, { childList: true, subtree: true, attributeFilter: ['open'] })
    document.addEventListener('focusin', moved)
    document.addEventListener('pointerdown', moved)
    return () => {
      watcher.disconnect()
      document.removeEventListener('focusin', moved)
      document.removeEventListener('pointerdown', moved)
    }
  }, [])
  return (
    <div ref={box} id={id} role="group" aria-label={label} tabIndex={-1} className={className}>
      {children}
    </div>
  )
}
