'use client'

import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react'

/**
 * A word with a dotted line. Pointing at it, the keyboard or a tap shows what it means. The box stays while the
 * mouse is on it, and Escape closes it.
 */
export function ExplainedWord({ meaning, children }: { meaning: string; children: ReactNode }) {
  const word = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLSpanElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const wasOpen = useRef(false)
  const [isOpen, setIsOpen] = useState(false)
  const id = useId()

  function show() {
    clearTimeout(timer.current)
    const [from, tip] = [word.current, box.current]
    if (!from || !tip || tip.matches(':popover-open')) return
    tip.showPopover()
    const place = from.getBoundingClientRect()
    const { width, height } = tip.getBoundingClientRect()
    const most = document.documentElement.clientWidth - width - 12
    const middle = place.left + place.width / 2 - width / 2
    tip.style.left = `${Math.max(12, Math.min(middle, most))}px`
    tip.style.top = `${place.top > height + 12 ? place.top - height - 6 : place.bottom + 6}px`
    setIsOpen(true)
  }
  function hide() {
    clearTimeout(timer.current)
    if (box.current?.matches(':popover-open')) box.current.hidePopover()
    setIsOpen(false)
  }
  /** Only for a mouse. A finger has no way to point without pressing. */
  function soon(event: PointerEvent, then: () => void, wait: number) {
    if (event.pointerType !== 'mouse') return
    clearTimeout(timer.current)
    timer.current = setTimeout(then, wait)
  }

  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    if (!isOpen) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && hide()
    const onPress = ({ target }: Event) => {
      if (!word.current?.contains(target as Node) && !box.current?.contains(target as Node)) hide()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPress)
    addEventListener('scroll', hide, { passive: true })
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPress)
      removeEventListener('scroll', hide)
    }
  }, [isOpen])

  return (
    <>
      <button
        ref={word}
        type="button"
        aria-describedby={id}
        onPointerEnter={(event) => soon(event, show, 120)}
        onPointerLeave={(event) => soon(event, hide, 200)}
        onPointerDown={() => (wasOpen.current = isOpen)}
        onFocus={(event) => event.currentTarget.matches(':focus-visible') && show()}
        onBlur={hide}
        // A mouse has it open already. A second tap closes it.
        onClick={() => (wasOpen.current ? hide() : show())}
        className="inline cursor-help text-left underline decoration-(--kec-fg-accent) decoration-dotted decoration-2 underline-offset-4 transition-colors duration-hover hover:bg-subtle"
      >
        {children}
      </button>
      <span
        ref={box}
        id={id}
        role="tooltip"
        popover="manual"
        onPointerEnter={(event) => soon(event, show, 0)}
        onPointerLeave={(event) => soon(event, hide, 200)}
        className="fixed inset-auto m-0 w-max max-w-[min(20rem,calc(100vw-1.5rem))] border-l-4 border-(--kec-bg-brand) bg-inverse px-4 py-3 type-body-sm font-normal whitespace-normal text-inverse opacity-0 transition-opacity duration-hover open:opacity-100 starting:open:opacity-0"
      >
        {meaning}
      </span>
    </>
  )
}
