import Link from 'next/link'
import { cx } from '@/lib/cx'
import { IconButton, IconLink } from './button'
import { Icon } from './icon'
import type { Href } from './link'

/** At most five places, so it fits the smallest phone. 0 is the gap. */
function places(page: number, pages: number) {
  if (pages <= 5) return Array.from({ length: pages }, (_, index) => index + 1)
  if (page <= 3) return [1, 2, 3, 0, pages]
  if (page >= pages - 2) return [1, 0, pages - 2, pages - 1, pages]
  return [1, 0, page, 0, pages]
}

const box = 'grid size-10 place-items-center type-label-md tabular-nums touch-target'

export function Pagination({
  page,
  pages,
  href,
  label = 'Pages',
}: {
  page: number
  pages: number
  href: (page: number) => Href
  label?: string
}) {
  if (pages < 2) return null
  const arrow = (to: number, icon: 'arrow-back' | 'arrow-forward', words: string) =>
    to < 1 || to > pages ? (
      <IconButton size="md" icon={icon} label={words} disabled />
    ) : (
      <IconLink size="md" icon={icon} label={words} href={href(to)} />
    )
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-x-[clamp(0px,(100%-17.5rem)/6,0.25rem)]">
        <li>{arrow(page - 1, 'arrow-back', 'Previous page')}</li>
        {places(page, pages).map((number, index) =>
          number === 0 ? (
            <li key={`gap-${index}`} className="grid size-10 place-items-center">
              <Icon name="more-horiz" />
            </li>
          ) : (
            <li key={number}>
              <Link
                href={href(number)}
                aria-label={`Page ${number}`}
                aria-current={number === page ? 'page' : undefined}
                className={cx(
                  box,
                  'transition-[background-color] duration-hover active:duration-press',
                  number === page
                    ? 'bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-pressed forced-colors:forced-color-adjust-none forced-colors:bg-[SelectedItem]! forced-colors:text-[SelectedItemText]!'
                    : 'bg-quiet hover:bg-quiet-hover active:bg-quiet-pressed',
                )}
              >
                {number}
              </Link>
            </li>
          ),
        )}
        <li>{arrow(page + 1, 'arrow-forward', 'Next page')}</li>
      </ul>
    </nav>
  )
}
