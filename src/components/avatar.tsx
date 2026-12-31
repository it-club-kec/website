import type { ReactNode } from 'react'
import { cx } from '@/lib/cx'
import type { Picture } from '@/lib/picture'
import { Icon, type IconSize } from './icon'

/** The corner piece of the logo. Never turn or mirror it. */
export const cutCorner = '[clip-path:polygon(0_0,100%_0,100%_100%,44.444%_100%,0_55.556%)]'

const sizes = {
  sm: 'size-10 type-label-md',
  md: 'size-16 type-heading-sm',
  lg: 'size-24 type-heading-lg',
}
const iconSizes: Record<AvatarSize, IconSize> = { sm: 'md', md: 'lg', lg: 'xl' }

export type AvatarSize = keyof typeof sizes

const initials = (name: string) => {
  const letters = name
    .trim()
    .split(/\s+/)
    .map((word) => Array.from(word)[0] ?? '')
  return `${letters[0]}${letters.length > 1 ? letters.at(-1) : ''}`.toUpperCase()
}

/** Shows `art` (the yak), or the picture, or the initials, or a person. Write the name next to it. */
export function Avatar({
  name,
  picture,
  art,
  size = 'sm',
  className,
}: {
  name?: string
  picture?: Picture
  art?: ReactNode
  size?: AvatarSize
  className?: string
}) {
  if (art) {
    return (
      <span className={cx('grid shrink-0 overflow-hidden', sizes[size], className)}>{art}</span>
    )
  }
  return (
    <span
      className={cx(
        'grid shrink-0 place-items-center bg-quiet-pressed text-default',
        sizes[size],
        cutCorner,
        className,
      )}
    >
      {picture ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={picture.small ?? picture.src}
          width={picture.width}
          height={picture.height}
          alt={picture.alt}
          loading="lazy"
          className="size-full object-cover"
        />
      ) : name?.trim() ? (
        <span aria-hidden="true">{initials(name)}</span>
      ) : (
        <Icon name="person" size={iconSizes[size]} />
      )}
    </span>
  )
}
