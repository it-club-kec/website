'use client'

import { useId, type ReactNode } from 'react'
import { Modal } from './modal'

/** Larger choices on a phone, such as filters. It behaves like `Dialog`. */
export function BottomSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={id}
      className="mx-auto mt-auto mb-0 max-h-[85dvh] w-full max-w-120 border-t border-default transition-[opacity,translate,overlay,display] motion-safe:translate-y-full motion-safe:open:translate-y-0 motion-safe:starting:open:translate-y-full"
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 px-5 pt-3 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="mx-auto h-1 w-10 bg-(--kec-border-control) active:opacity-64 touch-target"
        />
        <h2 id={id} className="type-heading-md">
          {title}
        </h2>
        {children}
      </div>
    </Modal>
  )
}
