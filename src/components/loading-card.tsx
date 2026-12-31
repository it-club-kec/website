import { cx } from '@/lib/cx'

/** Holds the place of an event card. Give only the first one a `label`, so it is said once. */
export function LoadingCard({ label, className }: { label?: string; className?: string }) {
  return (
    <div
      role={label ? 'status' : undefined}
      aria-hidden={label ? undefined : true}
      className={cx('border border-default bg-surface', className)}
    >
      {label && <span className="sr-only">{label}</span>}
      <div className="h-40 bg-quiet-hover" />
      <div className="flex gap-4 p-6">
        <div className="size-16 shrink-0 bg-quiet-hover" />
        <div className="grid flex-1 content-start gap-3">
          <div className="h-5 w-11/12 bg-quiet-hover" />
          <div className="h-3 w-7/12 bg-quiet-hover" />
          <div className="h-3 w-5/12 bg-quiet-hover" />
        </div>
      </div>
    </div>
  )
}
