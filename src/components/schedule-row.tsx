import { cx } from '@/lib/cx'
import { formatTime } from '@/lib/time'

/** Put the rows inside an `<ol>`. `startsAt` is ISO text, shown in Nepal time. */
export function ScheduleRow({
  startsAt,
  title,
  details,
  isBreak = false,
  isNow = false,
}: {
  startsAt: string
  title: string
  details?: string
  isBreak?: boolean
  isNow?: boolean
}) {
  const quiet = isNow ? 'text-on-brand' : 'text-muted'
  return (
    <li
      aria-current={isNow ? 'time' : undefined}
      className={cx(
        'flex flex-wrap gap-x-6 gap-y-1 border-b border-default p-4',
        isNow ? 'bg-brand text-on-brand' : isBreak && 'bg-subtle',
      )}
    >
      <div className="w-14 shrink-0 tablet:w-20">
        <time
          dateTime={startsAt}
          className={cx('type-heading-sm tabular-nums', isBreak && !isNow && 'text-muted')}
        >
          {formatTime(startsAt)}
        </time>
        {isNow && <p className="type-label-md">Now</p>}
      </div>
      <div className="grid min-w-0 flex-1 basis-28 grid-cols-1 gap-1 wrap-anywhere">
        <p className={isBreak ? 'type-body-md-strong' : 'type-heading-sm'}>{title}</p>
        {details && <p className={cx('type-body-sm', quiet)}>{details}</p>}
      </div>
    </li>
  )
}
