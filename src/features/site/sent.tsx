import type { ReactNode } from 'react'
import { Icon } from '@/components/icon'

/** For a title that appears after something was sent, so a screen reader says it. It needs `tabIndex={-1}`. */
export const takeFocus = (title: HTMLElement | null) => title?.focus()

/** Takes the place of a form that was sent. */
export function Sent({
  title,
  text,
  children,
}: {
  title: string
  text: string
  children: ReactNode
}) {
  return (
    <div className="grid grid-cols-1 justify-items-start gap-4 py-6">
      <Icon name="check-circle" className="size-16 text-accent" />
      <h2 ref={takeFocus} tabIndex={-1} className="type-heading-xl outline-none">
        {title}
      </h2>
      <p className="type-body-lg text-muted">{text}</p>
      <div className="flex max-w-full flex-wrap gap-4">{children}</div>
    </div>
  )
}
