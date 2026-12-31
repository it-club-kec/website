import { cx } from '@/lib/cx'
import type { QrPicture } from '@/lib/qr'

/** Black on white in both themes, because many cameras cannot read a light code on a dark page. */
export function QrCode({
  picture: { size, path },
  label,
  className,
}: {
  picture: QrPicture
  label: string
  className?: string
}) {
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className={cx('forced-color-adjust-none', className)}
    >
      <rect width={size} height={size} fill="white" />
      <path d={path} fill="black" />
    </svg>
  )
}
