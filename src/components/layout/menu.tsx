'use client'

import { type MouseEvent, type ReactNode, useEffect, useRef } from 'react'
import { IconButton } from '../button'

// Browsers that know these open and close the menu before our script has loaded.
const opens = { command: 'show-modal', commandfor: 'site-menu' }
const closes = { command: 'close', commandfor: 'site-menu' }

export function Menu({ bar, children }: { bar: ReactNode; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const box = dialog.current
    const close = () => box?.close()
    const wide = matchMedia('(width >= 75rem)')
    const widen = () => {
      if (!box?.open) return
      close()
      // The button that opened the menu is gone, so the focus goes to the logo.
      document.querySelector<HTMLElement>('header a[href="/"]:not([aria-label=Back])')?.focus()
    }
    wide.addEventListener('change', widen)
    addEventListener('popstate', close)
    return () => {
      close()
      wide.removeEventListener('change', widen)
      removeEventListener('popstate', close)
    }
  }, [])

  const open = () => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }
  const closeOnLink = (event: MouseEvent) => {
    if (event.target instanceof Element && event.target.closest('a')) dialog.current?.close()
  }

  return (
    <>
      <IconButton
        variant="ghost"
        icon="menu"
        label="Open menu"
        aria-haspopup="dialog"
        className="desktop:hidden"
        onClick={open}
        {...opens}
      />
      <dialog
        ref={dialog}
        id="site-menu"
        aria-label="Menu"
        onClick={closeOnLink}
        className="fixed inset-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-canvas text-default opacity-0 transition-[opacity,overlay,display] transition-discrete duration-close backdrop:bg-transparent open:opacity-100 open:duration-open starting:open:opacity-0"
      >
        <div className="flex min-h-16 flex-wrap items-center justify-end gap-x-4 py-1.5 pr-3 pl-5">
          {bar}
          <IconButton
            variant="ghost"
            icon="close"
            label="Close menu"
            autoFocus
            onClick={() => dialog.current?.close()}
            {...closes}
          />
        </div>
        <div className="origin-top-right border-b border-default px-[min(1.25rem,6.25vw)] pt-2 pb-6 transition-[scale] duration-open motion-safe:starting:scale-97">
          {children}
        </div>
      </dialog>
    </>
  )
}
