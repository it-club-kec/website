'use client'

import { type ReactNode, useEffect, useState, ViewTransition } from 'react'

const { documentElement: root } = globalThis.document ?? {}

/** Whether this click opens another page of the site in this tab. */
function opensPage(event: MouseEvent) {
  const link = event.target instanceof Element && event.target.closest('a')
  if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
    return false
  if ((link.target && link.target !== '_self') || link.hasAttribute('download')) return false
  return link.origin === location.origin && link.pathname !== location.pathname
}

/**
 * The cut from one page to the next. It waits until the new page is there, so it never slows one down.
 * Filters, forms and the browser's back button change the page without it.
 */
export function PageCut({ children }: { children: ReactNode }) {
  const [leaving, setLeaving] = useState(false)

  const end = (rest: number) => {
    setLeaving(false)
    setTimeout(() => delete root!.dataset.cut, rest)
  }

  useEffect(() => {
    if (leaving) {
      // The page may never come, for example without internet.
      const tooLate = setTimeout(() => end(0), 8000)
      return () => clearTimeout(tooLate)
    }
    const leave = (event: MouseEvent) => {
      if (!opensPage(event)) return
      root!.dataset.cut = ''
      setLeaving(true)
    }
    addEventListener('click', leave, true)
    return () => removeEventListener('click', leave, true)
  }, [leaving])

  return (
    <ViewTransition
      default="none"
      update={leaving ? 'cut' : 'none'}
      // Off at once: a page that arrives in two steps is cut only once. The styles stay until the band is gone.
      onUpdate={() => end(520)}
    >
      {children}
    </ViewTransition>
  )
}
