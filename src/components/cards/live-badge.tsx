import type { ReactNode } from 'react'
import { cx } from '@/lib/cx'
import motion from '../motion/motion.module.css'

/** The dot is decoration: `children` has to say what is going on. */
export function LiveBadge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex max-w-full items-center gap-2 bg-neutral-900 px-2 py-1 type-label-md wrap-anywhere text-(--kec-neutral-0)">
      <span
        aria-hidden="true"
        className={cx('size-3 shrink-0 scale-50 bg-ember-400', motion.pulse)}
      />
      <span>{children}</span>
    </span>
  )
}
