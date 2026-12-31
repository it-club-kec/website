import type { ReactNode } from 'react'
import { cx } from '@/lib/cx'

const sizes = {
  part: {
    box: 'gap-3 p-6',
    art: 'max-w-72',
    title: 'type-heading-md',
    text: 'type-body-md',
    actions: 'gap-3',
  },
  page: {
    box: 'page-width min-h-160 justify-center gap-6 section-space desktop:min-h-0',
    art: 'max-w-71 desktop:max-w-104',
    title: 'type-display-xl',
    text: 'type-body-lg',
    actions: 'gap-4',
  },
}

/**
 * Says what happened, then what to do next. Figma's five kinds (empty, no results, loading, error, done) differ
 * only in picture and words. `art` is a decoration 6 wide and 5 high. `live` reads the words out when they
 * appear without a new page: "polite" for loading and done, "urgent" for an error.
 */
export function StateMessage({
  size = 'part',
  heading: Heading = size === 'page' ? 'h1' : 'h2',
  title,
  text,
  art,
  live,
  children,
}: {
  size?: keyof typeof sizes
  heading?: 'h1' | 'h2' | 'h3'
  title: string
  text: ReactNode
  art?: ReactNode
  live?: 'polite' | 'urgent'
  children?: ReactNode
}) {
  const look = sizes[size]
  return (
    <div
      role={live && (live === 'urgent' ? 'alert' : 'status')}
      className={cx('flex flex-col items-center text-center', look.box)}
    >
      {art && (
        <div aria-hidden="true" className={cx('aspect-6/5 w-full', look.art)}>
          {art}
        </div>
      )}
      <Heading className={cx('max-w-full', look.title)}>{title}</Heading>
      <p className={cx('max-w-full text-muted', look.text)}>{text}</p>
      {children && (
        <div className={cx('flex max-w-full flex-wrap justify-center', look.actions)}>
          {children}
        </div>
      )}
    </div>
  )
}
