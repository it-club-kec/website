'use client'

import { useEffect, useRef, type FocusEvent, type PointerEvent, type ReactNode } from 'react'

const firstWait = 400
/** After one closes, the next one shows at once for this long. */
const stillWarm = 500
let lastClosed = 0

/** A short name under the mouse for a button that has only an icon. The button keeps its own label. */
export function Tooltip({ label, children }: { label: string; children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null)
  const tip = useRef<HTMLSpanElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  function show() {
    if (!box.current || !tip.current?.isConnected || tip.current.matches(':popover-open')) return
    tip.current.showPopover()
    const place = box.current.getBoundingClientRect()
    const { width, height } = tip.current.getBoundingClientRect()
    const middle = place.left + place.width / 2 - width / 2
    const most = document.documentElement.clientWidth - width - 8
    tip.current.style.left = `${Math.max(8, Math.min(middle, most))}px`
    tip.current.style.top = `${place.top > height + 12 ? place.top - height - 4 : place.bottom + 4}px`
  }

  function wait() {
    clearTimeout(timer.current)
    timer.current = setTimeout(show, Date.now() - lastClosed < stillWarm ? 0 : firstWait)
  }

  function hide() {
    clearTimeout(timer.current)
    if (!tip.current?.matches(':popover-open')) return
    tip.current.hidePopover()
    lastClosed = Date.now()
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && hide()
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      clearTimeout(timer.current)
    }
  }, [])

  return (
    <span
      ref={box}
      className="inline-flex"
      onPointerEnter={(event: PointerEvent) => event.pointerType === 'mouse' && wait()}
      onPointerLeave={hide}
      onPointerDown={hide}
      onFocus={(event: FocusEvent) => event.target.matches(':focus-visible') && wait()}
      onBlur={hide}
    >
      {children}
      <span
        ref={tip}
        popover="manual"
        aria-hidden="true"
        className="fixed inset-auto m-0 overflow-visible bg-inverse px-3 py-2 type-body-sm whitespace-nowrap text-inverse opacity-0 transition-opacity duration-hover open:opacity-100 starting:open:opacity-0 after:absolute after:-inset-1 after:-z-1"
      >
        {label}
      </span>
    </span>
  )
}
