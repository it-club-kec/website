'use client'

import { usePathname } from 'next/navigation'
import { type MouseEvent, type ReactNode, useEffect, useRef } from 'react'
import { IconButton } from '../button'

/** The whole menu on a small screen. The rail of icons stays behind it. */
export function Drawer({ logo, children }: { logo: ReactNode; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const path = usePathname()

  // Also after the browser's back button.
  useEffect(() => dialog.current?.close(), [path])

  const closeOnLinkOrOutside = ({ target, currentTarget }: MouseEvent) => {
    if (target === currentTarget || (target instanceof Element && target.closest('a'))) {
      dialog.current?.close()
    }
  }

  return (
    <>
      <IconButton
        variant="ghost"
        size="md"
        icon="left-panel-open"
        label="Open menu"
        aria-haspopup="dialog"
        data-tour="menu-open"
        className="h-11 w-full desktop:hidden"
        onClick={() => dialog.current?.showModal()}
      />
      <dialog
        ref={dialog}
        aria-label="Menu"
        onClick={closeOnLinkOrOutside}
        className="fixed inset-y-0 left-0 h-dvh max-h-none w-66 max-w-[85vw] -translate-x-full overscroll-contain bg-surface text-default transition-[translate,overlay,display] transition-discrete duration-close backdrop:bg-scrim open:translate-x-0 open:duration-open motion-reduce:transition-none starting:open:-translate-x-full"
      >
        <div className="flex h-full flex-col gap-1 overflow-y-auto px-4 py-6">
          <div className="flex shrink-0 items-start justify-between gap-2 pb-4">
            {logo}
            <IconButton
              variant="ghost"
              icon="close"
              label="Close menu"
              autoFocus
              className="-mt-2 -mr-2"
              onClick={() => dialog.current?.close()}
            />
          </div>
          {children}
        </div>
      </dialog>
    </>
  )
}
