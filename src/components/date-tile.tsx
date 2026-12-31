import { cx } from '@/lib/cx'
import { dateTile } from '@/lib/time'
import { cutCorner } from './avatar'

const tones = {
  volt: 'bg-brand text-on-brand',
  accent: 'bg-accent text-on-brand',
  inverse: 'bg-inverse text-inverse',
}
const sizes = { sm: 'size-16 pr-2 pb-1', lg: 'size-32 pt-1 pr-4 pb-2' }
const dayType = { sm: '-mt-px type-heading-lg', lg: 'type-display-lg' }
const monthType = { sm: 'type-label-md', lg: 'type-heading-lg' }

export type DateTileTone = keyof typeof tones

/** `at` is ISO text. The tile shows the day in Nepal. */
export function DateTile({
  at,
  tone = 'volt',
  size = 'sm',
  className,
}: {
  at: string
  tone?: DateTileTone
  size?: keyof typeof sizes
  className?: string
}) {
  const { day, month } = dateTile(at)
  return (
    <time
      dateTime={at}
      className={cx(
        'flex shrink-0 flex-col items-end justify-between',
        sizes[size],
        tones[tone],
        cutCorner,
        className,
      )}
    >
      <span className={dayType[size]}>{day}</span> <span className={monthType[size]}>{month}</span>
    </time>
  )
}
