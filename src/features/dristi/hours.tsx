import { cx } from '@/lib/cx'

/** Ten small bars for the last ten hours. The words next to them hold the numbers. */
export function Hours({ hours }: { hours: number[] }) {
  const most = Math.max(1, ...hours)
  const tallest = hours.lastIndexOf(most)
  return (
    <div aria-hidden="true" className="flex h-8 shrink-0 items-end gap-1">
      {hours.map((commits, hour) => (
        <div
          key={hour}
          className={cx(
            'w-2 forced-color-adjust-none',
            hour === tallest ? 'bg-strong' : 'bg-(--kec-neutral-400)',
          )}
          style={{ height: `${Math.max(6, (commits / most) * 100)}%` }}
        />
      ))}
    </div>
  )
}
