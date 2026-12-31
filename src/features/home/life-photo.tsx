import type { Route } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { CardPicture, HoverLine } from '@/components/cards/card'
import { Icon } from '@/components/icon'
import { cx } from '@/lib/cx'
import type { LifePicture } from './club-life'

const slide = 'transition-[translate,scale] duration-reveal motion-reduce:transition-none'

/** A photo in the look of the club: the cut of the logo in its corner, and its name on a label that turns volt. */
export function LifePhoto({
  photo,
  sizes,
  className,
}: {
  photo: LifePicture
  sizes: string
  className: string
}) {
  const { album, alt } = photo
  const name = album?.title ?? alt
  const box = cx('group relative block overflow-hidden', className)
  const inside: ReactNode = (
    <>
      <CardPicture
        picture={photo}
        sizes={sizes}
        className="absolute inset-0 transition-[scale] duration-500 motion-safe:group-hover:scale-103 motion-safe:group-focus-visible:scale-103"
      />
      {/* In the color of the section, so the corner looks cut off. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-px -right-px size-7 bg-subtle [clip-path:polygon(0_0,100%_0,100%_100%)] tablet:size-10"
      />
      {name && (
        <span
          // The picture says the same words to a screen reader, except in an album.
          aria-hidden={!album}
          data-theme="dark"
          className="absolute bottom-0 left-0 flex max-w-[92%] overflow-hidden bg-canvas text-default"
        >
          <span
            aria-hidden="true"
            className={cx(
              'absolute inset-0 origin-left scale-x-0 bg-brand group-hover:scale-x-100 group-focus-visible:scale-x-100',
              slide,
            )}
          />
          <span className="relative flex min-w-0 items-center gap-2 px-2 py-1 type-label-sm transition-colors duration-line group-hover:text-on-brand group-focus-visible:text-on-brand tablet:px-4 tablet:py-3 tablet:type-label-lg">
            <span className="line-clamp-2 min-w-0 wrap-anywhere">{name}</span>
            {album && <Icon name="arrow-forward" className="shrink-0" />}
          </span>
        </span>
      )}
      <HoverLine />
    </>
  )
  return album ? (
    <Link href={`/gallery/${album.slug}` as Route} className={box}>
      {inside}
    </Link>
  ) : (
    <div className={box}>{inside}</div>
  )
}
