import { useId } from 'react'
import { cx } from '@/lib/cx'

const tones = {
  default: 'bg-primary',
  done: 'bg-(--kec-status-success-fg)',
  error: 'bg-(--kec-status-danger-fg)',
}

/** `text` says the same as the bar in words, such as "28 of 40". */
export function ProgressBar({
  label,
  value,
  max = 100,
  text,
  tone = 'default',
  className,
}: {
  label: string
  value: number
  max?: number
  text?: string
  tone?: keyof typeof tones
  className?: string
}) {
  const id = useId()
  const part = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0
  const words = text ?? `${Math.round(part * 100)}%`
  return (
    <div className={cx('grid gap-2 type-label-md', className)}>
      <div className="flex justify-between gap-2">
        <span id={id}>{label}</span>
        <span className="text-muted tabular-nums">{words}</span>
      </div>
      <div
        role="progressbar"
        aria-labelledby={id}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={words}
        className="h-2 overflow-hidden bg-(--kec-border-default) forced-colors:outline-1"
      >
        <div
          className={cx(
            'h-full origin-left transition-[scale] duration-open motion-reduce:transition-none forced-colors:bg-[CanvasText]!',
            tones[tone],
          )}
          style={{ scale: `${part} 1` }}
        />
      </div>
    </div>
  )
}
