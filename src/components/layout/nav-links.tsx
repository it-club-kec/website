'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cx } from '@/lib/cx'
import { Icon } from '../icon'
import { headerLinks, menuLinks } from './nav'

const bar = {
  link: 'relative flex h-12 items-center px-1 type-label-lg transition-colors duration-hover active:text-default/64 after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:origin-left after:transition-transform after:duration-line motion-reduce:after:transition-none',
  current: 'text-default after:bg-(--kec-fg-accent)',
  other:
    'text-muted hover:text-default after:scale-x-0 after:bg-(--kec-border-control) hover:after:scale-x-100 active:after:scale-x-100',
}

const row = {
  link: 'group relative flex items-center gap-[min(0.5rem,2.5vw)] border-b border-default pt-4 pb-[15px] type-heading-md transition-colors duration-hover',
  current: 'bg-brand px-3 text-on-brand',
  other:
    'bg-quiet text-default hover:bg-quiet-hover active:bg-quiet-pressed before:absolute before:inset-y-0 before:left-0 before:w-1.5 before:origin-left before:scale-x-0 before:bg-brand before:transition-transform before:duration-line hover:before:scale-x-100 active:before:scale-x-100 motion-reduce:before:transition-none',
}
const slide = 'transition-transform duration-line motion-reduce:transition-none'

/** "page" for the page itself, "true" for a page inside that part of the site. */
function currentMark(href: string, path?: string) {
  if (path === href) return 'page'
  // The gallery shows what happened at the events, and has no link of its own here.
  const isGallery = href === '/events' && path?.startsWith('/gallery')
  return isGallery || path?.startsWith(`${href}/`) ? 'true' : undefined
}

type Look = { look: 'bar' | 'rows' }

/** Without `path` nothing is marked. That is also the first HTML of a page whose address is not known yet. */
export function NavLinks({ look, path }: Look & { path?: string }) {
  return look === 'bar' ? (
    <ul className="flex gap-6">
      {headerLinks.map(({ label, href }) => {
        const mark = currentMark(href, path)
        return (
          <li key={href}>
            <Link
              href={href}
              prefetch={false}
              aria-current={mark}
              className={cx(bar.link, mark ? bar.current : bar.other)}
            >
              {label}
            </Link>
          </li>
        )
      })}
    </ul>
  ) : (
    <ul>
      {menuLinks.map(({ label, href }) => {
        const mark = currentMark(href, path)
        return (
          <li key={href}>
            <Link
              href={href}
              prefetch={false}
              aria-current={mark}
              className={cx(row.link, mark ? row.current : row.other)}
            >
              <span
                className={cx(
                  'grow',
                  !mark && slide,
                  !mark && 'group-hover:translate-x-5 group-active:translate-x-5',
                )}
              >
                {label}
              </span>
              <Icon
                name="arrow-forward"
                size="lg"
                className={mark ? undefined : `text-muted ${slide} group-hover:-translate-x-2`}
              />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

export function CurrentNavLinks(props: Look) {
  return <NavLinks {...props} path={usePathname()} />
}
