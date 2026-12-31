import Link from 'next/link'
import type { ReactNode } from 'react'
import { Badge, type BadgeTone } from '../badge'
import type { Href } from '../link'

/** The list on a page such as Events. Each line is a `ContentRow`. */
export function ContentList({
  label,
  'data-tour': tour,
  children,
}: {
  label: string
  'data-tour'?: string
  children: ReactNode
}) {
  return (
    <ul aria-label={label} data-tour={tour} className="bg-surface">
      {children}
    </ul>
  )
}

/** `children` are the small buttons at the end: size "sm" and variant "ghost". */
export function ContentRow({
  title,
  href,
  text,
  badge,
  edited,
  heading: Title = 'h2',
  children,
}: {
  title: string
  /** Where the title leads. Left out for something in the trash. */
  href?: Href
  text: ReactNode
  badge: { label: string; tone: BadgeTone }
  edited: string
  /** "h3" under the name of a month. */
  heading?: 'h2' | 'h3'
  children?: ReactNode
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-2 tablet:gap-x-6 border-b border-default px-[min(1.5rem,5vw)] py-4">
      <div className="flex min-w-0 flex-1 basis-40 flex-col gap-x-6 gap-y-2 desktop:flex-row desktop:items-center">
        <div className="min-w-0 grow wrap-anywhere">
          <Title className="type-label-lg">
            {href ? (
              <Link href={href} className="underline-offset-4 hover:underline">
                {title}
              </Link>
            ) : (
              title
            )}
          </Title>
          <p className="type-body-sm text-muted">{text}</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 desktop:shrink-0 desktop:gap-x-6">
          <span className="desktop:w-30">
            <Badge tone={badge.tone}>{badge.label}</Badge>
          </span>
          <span className="type-body-sm text-muted desktop:w-50">{edited}</span>
        </div>
      </div>
      <div className="flex shrink-0 items-center tablet:gap-6">{children}</div>
    </li>
  )
}
