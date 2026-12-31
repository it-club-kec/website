import type { ReactNode } from 'react'
import { cx } from '@/lib/cx'

const tones = {
  neutral: 'bg-quiet-pressed text-default',
  brand: 'bg-brand text-on-brand',
  accent: 'bg-accent text-on-brand',
  success: 'bg-success text-success',
  warning: 'bg-warning text-warning',
  danger: 'bg-danger text-danger',
  info: 'bg-info text-info',
}

export type BadgeTone = keyof typeof tones

/** Neutral, brand and accent mark a kind. The other tones mark a status. */
export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: BadgeTone
  className?: string
  children: ReactNode
}) {
  return (
    <span className={cx('inline-flex shrink-0 px-2 py-1 type-label-sm', tones[tone], className)}>
      {children}
    </span>
  )
}
