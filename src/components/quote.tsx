import type { ReactNode } from 'react'
import { cx } from '@/lib/cx'
import { Avatar } from './avatar'

export function Quote({
  text,
  name,
  about,
  avatar,
  className,
}: {
  text: string
  name?: string
  about?: string
  avatar?: ReactNode
  className?: string
}) {
  return (
    <figure className={cx('grid gap-6 bg-subtle p-6', className)}>
      <blockquote className="type-heading-md">{text}</blockquote>
      {(name || about) && (
        <figcaption className="flex items-center gap-3">
          {avatar ?? (name && <Avatar name={name} />)}
          <span className="grid">
            {name && <span className="type-label-md">{name}</span>}
            {about && <span className="type-body-sm text-muted">{about}</span>}
          </span>
        </figcaption>
      )}
    </figure>
  )
}
