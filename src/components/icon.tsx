import { iconsFile } from '@/lib/public-env'
import type { IconName } from './icon-names'

const sizes = { sm: 16, md: 20, lg: 24, xl: 40 }

export type IconSize = keyof typeof sizes

/** Always decoration. The words next to it, or the button's label, carry the meaning. */
export function Icon({
  name,
  size = 'md',
  className,
}: {
  name: IconName
  size?: IconSize
  className?: string
}) {
  return (
    <svg
      width={sizes[size]}
      height={sizes[size]}
      fill="currentColor"
      aria-hidden="true"
      className={`shrink-0 ${className ?? ''}`}
    >
      <use href={`${iconsFile}#${name}`} />
    </svg>
  )
}
