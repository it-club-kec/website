import Image from 'next/image'
import { cx } from '@/lib/cx'

/** A drawn certificate, always as wide as its place. `src` is an address or the drawing itself. */
export function PaperPicture({
  src,
  alt,
  className,
}: {
  src: string
  alt: string
  className?: string
}) {
  return (
    <Image
      src={src.startsWith('<svg') ? `data:image/svg+xml,${encodeURIComponent(src)}` : src}
      alt={alt}
      width={842}
      height={595}
      unoptimized
      loading="eager"
      className={cx('h-auto w-full border border-default', className)}
    />
  )
}
