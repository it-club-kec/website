import Link from 'next/link'
import type { Href } from './link'

export const tabRow = 'flex flex-wrap border-b border-default'

const tab =
  'relative -mb-px inline-flex min-h-12 select-none items-center px-(--tab-space,1rem) type-label-lg after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:origin-left after:transition-[scale] after:duration-line motion-reduce:after:transition-none'

export const tabLook = (current: boolean) =>
  current
    ? `${tab} text-default after:bg-strong forced-colors:after:bg-[CanvasText]!`
    : `${tab} text-muted after:scale-x-0 after:bg-(--kec-border-control) hover:text-default hover:after:scale-x-100 active:text-default active:opacity-64`

/** Each tab is a page with its own address. For tabs inside one page, use `TabPanels`. */
export function Tabs({
  label,
  items,
  current,
}: {
  label: string
  items: { label: string; href: Href }[]
  current: string
}) {
  return (
    <nav aria-label={label}>
      <ul className={tabRow}>
        {items.map((item) => (
          <li key={item.label}>
            <Link
              href={item.href}
              aria-current={item.label === current ? 'page' : undefined}
              className={tabLook(item.label === current)}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
