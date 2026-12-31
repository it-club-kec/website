import type { Route } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { ButtonLink } from '@/components/button'
import { linkShape } from '@/lib/link-shape'

export const isSafe = (href: string) => linkShape.test(href)

/** Staff write some links. An unsafe one does not show, and another website opens in a new tab and says so. */
export function AnyLink({
  href,
  as: Element = Link,
  children,
  ...rest
}: {
  href: string
  as?: typeof Link | typeof ButtonLink
  className?: string
  /** False keeps the code of the other page away until a press. */
  prefetch?: false
  children: ReactNode
}) {
  if (!isSafe(href)) return null
  const outside = href.startsWith('https://')
  return (
    <Element
      href={href as Route}
      {...(outside && { target: '_blank', rel: 'noopener noreferrer' })}
      {...rest}
    >
      {children}
      {outside && <span className="sr-only"> (opens in a new tab)</span>}
    </Element>
  )
}
