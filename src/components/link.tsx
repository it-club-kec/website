import Link from 'next/link'
import type { ComponentProps, ReactNode } from 'react'
import { cx } from '@/lib/cx'
import { Icon } from './icon'
import type { IconName } from './icon-names'

export type Href = ComponentProps<typeof Link>['href']

const line =
  'before:absolute before:inset-x-0 before:bottom-1.5 before:h-0.5 before:origin-left before:scale-x-0 before:bg-current before:transition-[scale] before:duration-line hover:before:scale-x-100 motion-reduce:before:transition-none'

const looks = {
  action: `group inline-flex min-h-10 items-center gap-2 pr-1 type-label-lg text-accent active:opacity-64 touch-target ${line}`,
  inline: 'underline decoration-1 underline-offset-4 hover:decoration-2 active:opacity-64',
}

/** `action` stands alone and grows a line. `inline` sits inside a sentence. */
export type LinkLook = keyof typeof looks

function MovingIcon({ name }: { name: IconName }) {
  return (
    <Icon
      name={name}
      className="transition-[translate] duration-line motion-safe:group-hover:translate-x-1"
    />
  )
}

export function TextLink({
  look = 'action',
  arrow = look === 'action',
  className,
  children,
  ...rest
}: { look?: LinkLook; arrow?: boolean } & Omit<ComponentProps<typeof Link>, 'look'>) {
  return (
    <Link className={cx(looks[look], className)} {...rest}>
      {children}
      {arrow && <MovingIcon name="arrow-forward" />}
    </Link>
  )
}

/** For other websites and email. Any other kind of address shows as plain words. */
export function ExternalLink({
  href,
  look = 'action',
  className,
  children,
}: {
  href: string
  look?: LinkLook
  className?: string
  children: ReactNode
}) {
  if (href.startsWith('mailto:')) {
    return (
      <a href={href} className={cx(looks[look], className)}>
        {children}
      </a>
    )
  }
  if (!href.startsWith('https://')) return <span className={className}>{children}</span>
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cx(looks[look], className)}>
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
      {look === 'action' && <Icon name="open-in-new" />}
    </a>
  )
}
