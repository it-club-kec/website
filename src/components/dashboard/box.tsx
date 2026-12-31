import { type ReactNode, useId } from 'react'
import { cx } from '@/lib/cx'

/** A white box with a title. `side` stands at the end of the title's line, such as a `Badge`. */
export function Box({
  title,
  side,
  id: address,
  className,
  'data-tour': tour,
  children,
}: {
  title: string
  side?: ReactNode
  /** For links that end in #id. */
  id?: string
  className?: string
  'data-tour'?: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <section
      id={address}
      data-tour={tour}
      aria-labelledby={id}
      className={cx(
        'grid min-w-0 grid-cols-1 content-start gap-4 border border-default bg-surface p-[min(1.5rem,6.25vw)]',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="type-heading-sm">
          {title}
        </h2>
        {side}
      </div>
      {children}
    </section>
  )
}
