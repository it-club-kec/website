import type { Route } from 'next'
import Link from 'next/link'
import { Icon } from '../icon'

/**
 * Title of a page section, with an optional link to the full page. Its code loads after a press, because
 * Home has several of these links and would go over its limit of 170 kB on a phone.
 */
export function SectionHeading({
  title,
  id,
  link,
}: {
  title: string
  id?: string
  link?: { label: string; href: Route }
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-6">
      <h2 id={id} className="min-w-0 grow basis-32 type-heading-xl">
        {title}
      </h2>
      {link && (
        <Link
          href={link.href}
          prefetch={false}
          className="group inline-flex h-10 shrink-0 touch-target items-center gap-2 pr-1 type-label-lg text-accent before:absolute before:inset-x-0 before:bottom-1.5 before:h-0.5 before:origin-left before:scale-x-0 before:bg-(--kec-fg-accent) before:transition-transform before:duration-line hover:before:scale-x-100 active:text-accent/64 active:before:scale-x-100 motion-reduce:before:transition-none"
        >
          {link.label}
          <Icon
            name="arrow-forward"
            className="transition-transform duration-line group-hover:translate-x-1 motion-reduce:transition-none"
          />
        </Link>
      )}
    </div>
  )
}
