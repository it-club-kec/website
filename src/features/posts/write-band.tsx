import type { ReactNode } from 'react'
import { ButtonLink } from '@/components/button'
import { cx } from '@/lib/cx'

/** The colored band at the end of a list that asks people to write. It looks the same in both themes. */
export function WriteBand({
  title,
  text,
  button,
  color,
  children,
}: {
  title: string
  text: string
  button: string
  color: 'bg-brand' | 'bg-accent'
  children?: ReactNode
}) {
  return (
    <section data-theme="light" className={cx('text-default', color)}>
      <div className="page-width flex flex-col items-start gap-8 section-space tablet:flex-row tablet:items-center">
        {children}
        <div className="grid min-w-0 grow gap-2 wrap-anywhere max-tablet:max-w-full">
          <h2 className="type-display-lg">{title}</h2>
          <p className="type-body-lg">{text}</p>
        </div>
        <ButtonLink href="/sign-up" iconAfter="arrow-forward">
          {button}
        </ButtonLink>
      </div>
    </section>
  )
}
