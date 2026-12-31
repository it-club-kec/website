import type { ReactNode } from 'react'
import { cx } from '@/lib/cx'
import { IconButton } from './button'
import { Icon } from './icon'
import type { IconName } from './icon-names'

const tones = {
  info: { box: 'bg-info', title: 'text-info', icon: 'info-fill' },
  success: { box: 'bg-success', title: 'text-success', icon: 'check-circle-fill' },
  warning: { box: 'bg-warning', title: 'text-warning', icon: 'warning-fill' },
  danger: { box: 'bg-danger', title: 'text-danger', icon: 'error-fill' },
} satisfies Record<string, { box: string; title: string; icon: IconName }>

export type AlertTone = keyof typeof tones

/** Set `live` when it appears after something the person did, so a screen reader says it at once. */
export function Alert({
  tone = 'info',
  title,
  children,
  live = false,
  onClose,
  className,
}: {
  tone?: AlertTone
  title: string
  children?: ReactNode
  live?: boolean
  onClose?: () => void
  className?: string
}) {
  const { box, title: titleColor, icon } = tones[tone]
  return (
    <div
      role={live ? 'alert' : undefined}
      className={cx('flex flex-wrap gap-3 p-4', box, className)}
    >
      <Icon name={icon} size="lg" className={titleColor} />
      <div className="grid min-w-0 flex-[1_1_8rem] grid-cols-1 gap-1 wrap-anywhere">
        <p className={cx('type-heading-sm', titleColor)}>{title}</p>
        {children && <div>{children}</div>}
      </div>
      {onClose && (
        <IconButton variant="ghost" size="md" icon="close" label="Close" onClick={onClose} />
      )}
    </div>
  )
}
