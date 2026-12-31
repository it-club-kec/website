import Link from 'next/link'
import type { ReactNode } from 'react'
import { Icon } from './icon'
import type { NavLink } from './layout/nav'

/** For pages from the second level down. */
export function Breadcrumb({ trail, current }: { trail: NavLink[]; current: ReactNode }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-x-2 type-body-sm">
        {trail.map(({ label, href }) => (
          <li key={href} className="flex items-center gap-2 text-muted">
            <Link
              href={href}
              className="inline-flex h-10 touch-target items-center transition-colors duration-hover hover:text-default active:text-default/64"
            >
              {label}
            </Link>
            <Icon name="chevron-right" size="sm" />
          </li>
        ))}
        <li aria-current="page">{current}</li>
      </ol>
    </nav>
  )
}
