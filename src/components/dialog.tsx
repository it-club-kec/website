'use client'

import { useId, type ReactNode } from 'react'
import { ActionRow } from './action-row'
import { IconButton } from './button'
import { Modal } from './modal'

/**
 * Keep it on the page and switch `open`, so it can close smoothly and give focus back.
 * A press outside closes it, unless something inside was changed. For a form, put the `Form`
 * inside and give the buttons to the form.
 */
export function Dialog({
  open,
  onClose,
  title,
  actions,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  /** Large buttons, the safe one first. */
  actions?: ReactNode
  children?: ReactNode
}) {
  const id = useId()
  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={id}
      className="m-auto max-h-[calc(100dvh-2.5rem)] w-[min(30rem,calc(100%-2.5rem))] transition-[opacity,scale,overlay,display] motion-safe:scale-97 motion-safe:open:scale-100 motion-safe:starting:open:scale-97"
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 p-6">
        <div className="flex flex-wrap-reverse items-end justify-end gap-4">
          <h2 id={id} className="min-w-0 flex-[1_1_min-content] type-heading-md wrap-break-word">
            {title}
          </h2>
          <IconButton variant="ghost" size="md" icon="close" label="Close" onClick={onClose} />
        </div>
        {typeof children === 'string' ? <p className="text-muted">{children}</p> : children}
        {actions && <ActionRow>{actions}</ActionRow>}
      </div>
    </Modal>
  )
}
