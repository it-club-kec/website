'use client'

import { useContext, useEffect, useEffectEvent, useRef, type ReactNode } from 'react'
import { Button, IconButton } from '@/components/button'
import { FormContext } from '@/components/form-context'

/**
 * Stands beside the text on a computer. On a phone it is a sheet over the page, so writing comes
 * first. It is one element for both, so nothing typed gets lost when the window changes.
 */
export function AboutSheet({
  id,
  title,
  hidden,
  fields,
  children,
}: {
  id: string
  title: string
  hidden: boolean
  /** The names of its fields. An error on one of them opens it. */
  fields: string[]
  children: ReactNode
}) {
  const sheet = useRef<HTMLDivElement>(null)
  const errors = useContext(FormContext)?.errors
  const hasError = Object.keys(errors ?? {}).some((name) => fields.includes(name))
  useEffect(() => {
    const isBeside = matchMedia('(min-width: 75rem)').matches
    if (hasError && !isBeside && !sheet.current?.matches(':popover-open'))
      sheet.current?.showPopover()
  }, [hasError, errors])
  useEffect(() => {
    const wide = matchMedia('(min-width: 75rem)')
    const changed = () => wide.matches && sheet.current?.hidePopover()
    wide.addEventListener('change', changed)
    return () => wide.removeEventListener('change', changed)
  }, [])
  const close = () => {
    sheet.current?.hidePopover()
    document.querySelector<HTMLElement>(`[popovertarget="${id}"]`)?.focus()
  }
  const escape = useEffectEvent((event: KeyboardEvent) => {
    const isOpen = sheet.current?.matches(':popover-open')
    // A dialog on top, like the one for covers, closes first.
    if (event.key === 'Escape' && isOpen && !document.querySelector('dialog[open]')) close()
  })
  useEffect(() => {
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [])
  return (
    <div
      ref={sheet}
      id={id}
      popover="manual"
      hidden={hidden}
      onToggle={(event) => {
        if (event.target !== sheet.current) return
        const isOpen = event.newState === 'open'
        document.documentElement.style.overflow = isOpen ? 'hidden' : ''
        if (isOpen && !hasError) sheet.current?.querySelector('button')?.focus()
      }}
      role="group"
      aria-label={title}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-canvas p-4 text-default desktop:static desktop:col-start-2 desktop:flex desktop:h-auto desktop:min-w-0 desktop:flex-col desktop:overflow-visible desktop:bg-transparent desktop:p-0 [&[hidden]]:hidden"
    >
      <div className="mb-4 flex justify-end desktop:hidden">
        <IconButton icon="close" label="Close" variant="secondary" onClick={close} />
      </div>
      <div className="flex flex-col gap-6">{children}</div>
    </div>
  )
}

export function OpenAbout({ sheet }: { sheet: string }) {
  return (
    <Button
      variant="secondary"
      size="md"
      popoverTarget={sheet}
      data-tour="post-about"
      className="desktop:hidden"
    >
      About
    </Button>
  )
}
