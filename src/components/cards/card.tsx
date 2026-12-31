import type { Route } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Icon } from '@/components/icon'
import { cx } from '@/lib/cx'
import type { Picture } from '@/lib/picture'

/** Every card has this. A long word breaks, and a printed page never cuts a card in two. */
export const cardBase = 'min-w-0 break-inside-avoid wrap-anywhere'

/** The pressed color is see-through, so it lies on the card color as a picture instead of replacing it. */
export const cardFrame = `${cardBase} group relative flex border border-default bg-surface transition-[border-color,scale] duration-hover hover:border-strong active:scale-99 active:border-strong active:bg-[image:linear-gradient(var(--kec-action-quiet-bg-hover)_0_0)] active:duration-press motion-reduce:active:scale-100`

/** Grows with big letters until it would take the room of the words. */
export const cardSpace = 'p-[min(1.5rem,7.5vw)]'

/** The title is the only link of a card, and its empty layer covers the card. A screen reader hears one short name. */
export function CardLink({
  href,
  prefetch,
  children,
}: {
  href: string
  prefetch?: false
  children: ReactNode
}) {
  return (
    <Link
      href={href as Route}
      prefetch={prefetch}
      className="outline-none after:absolute after:inset-0 focus-visible:after:outline-3 focus-visible:after:outline-offset-2 focus-visible:after:outline-(--kec-border-focus)"
    >
      {children}
    </Link>
  )
}

export type Heading = 'h2' | 'h3' | 'h4'

/** An uploaded picture has a small file, 640 wide at most. A drawing stays sharp at every size and has none. */
export const pictureSizes = ({ src, small, width }: Picture, sizes: string) =>
  small && width > 640 ? { srcSet: `${small} 640w, ${src} ${width}w`, sizes } : undefined

/** One card in a row on phones, two on tablets and three on computers. */
const threeInRow = '(width >= 75rem) 411px, (width >= 48rem) 50vw, 100vw'

/** The ratio is fixed by the box, so nothing jumps and a photo of any shape fits. */
export function CardPicture({
  picture,
  eager = false,
  sizes = threeInRow,
  className = 'aspect-video',
}: {
  picture: Picture
  eager?: boolean
  /** How wide it shows, for browsers that choose between the two files. */
  sizes?: string
  className?: string
}) {
  return (
    <span className={cx('block overflow-hidden bg-subtle', className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        {...pictureSizes(picture, sizes)}
        src={picture.src}
        width={picture.width}
        height={picture.height}
        alt={picture.alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        className="size-full object-cover"
      />
    </span>
  )
}

export function HoverLine({ className = 'bottom-0 h-1 duration-card' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'pointer-events-none absolute inset-x-0 origin-left scale-x-0 bg-(--kec-fg-accent) transition-[scale] group-hover:scale-x-100 motion-reduce:transition-none',
        className,
      )}
    />
  )
}

export function CardArrow({ large = false }: { large?: boolean }) {
  return (
    <Icon
      name="arrow-forward"
      size={large ? 'lg' : 'md'}
      className="transition-[translate] duration-card motion-safe:group-hover:translate-x-1"
    />
  )
}
