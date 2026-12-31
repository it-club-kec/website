'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cx } from '@/lib/cx'
import { Icon } from '../icon'
import type { IconName } from '../icon-names'
import type { NavLink } from '../layout/nav'

/** `rail` leaves only the icons, unless the menu around it is wide. The names stay there for screen readers. */
export function SectionLinks({
  links,
  rail,
}: {
  /** `waiting` is how many things on that page wait for this person. */
  links: (NavLink & { icon: IconName; also?: string; waiting?: number })[]
  rail: boolean
}) {
  const path = usePathname()
  return (
    <ul className="grid gap-1">
      {links.map(({ label, href, also, icon, waiting = 0 }) => {
        const inside =
          (href !== '/dashboard' && path.startsWith(`${href}/`)) ||
          (also && `${path}/`.startsWith(`${also}/`))
        const current = path === href ? 'page' : inside ? 'true' : undefined
        return (
          <li key={href}>
            <Link
              href={href}
              prefetch={false}
              data-tour={href}
              aria-current={current}
              title={rail ? label : undefined}
              className={cx(
                'relative flex min-h-11 items-center gap-3 py-2 type-label-lg transition-colors duration-hover focus-visible:-outline-offset-3',
                rail
                  ? 'justify-center desktop:in-data-wide:justify-start desktop:in-data-wide:px-4'
                  : 'px-4',
                current
                  ? 'bg-brand text-on-brand'
                  : 'bg-quiet text-default hover:bg-quiet-hover active:bg-quiet-pressed',
              )}
            >
              <Icon name={icon} className={current ? undefined : 'text-muted'} />
              <span
                className={cx(
                  'min-w-0 wrap-anywhere',
                  rail && 'sr-only desktop:in-data-wide:not-sr-only',
                )}
              >
                {label}
              </span>
              {waiting > 0 && (
                <span
                  className={cx(
                    'bg-primary px-1.5 type-label-sm text-on-primary',
                    rail
                      ? 'absolute top-0.5 right-0.5 desktop:in-data-wide:static desktop:in-data-wide:ml-auto'
                      : 'ml-auto',
                  )}
                >
                  {waiting > 99 ? '99+' : waiting}
                  <span className="sr-only"> waiting</span>
                </span>
              )}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
