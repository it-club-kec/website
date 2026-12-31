import type { Key, ReactNode } from 'react'
import { cx } from '@/lib/cx'

export type Column<Row> = {
  label: string
  cell: (row: Row) => ReactNode
  align?: 'start' | 'end'
  strong?: boolean
  /** For dates and numbers. Other cells wrap. */
  nowrap?: boolean
  /** Left out on a phone. Say it in another cell there. */
  wide?: boolean
}

/* A soft edge appears on the side where more columns are hidden. The covers move with the table. */
const moreToSee =
  '[background:linear-gradient(to_right,var(--kec-bg-surface)_40%,transparent)_left/3rem_100%_no-repeat_local,linear-gradient(to_left,var(--kec-bg-surface)_40%,transparent)_right/3rem_100%_no-repeat_local,linear-gradient(to_right,var(--kec-action-quiet-bg-pressed),transparent)_left/1.5rem_100%_no-repeat_scroll,linear-gradient(to_left,var(--kec-action-quiet-bg-pressed),transparent)_right/1.5rem_100%_no-repeat_scroll,var(--kec-bg-surface)]'

/** The first column names the row. Wide tables scroll inside their own box. */
export function Table<Row>({
  caption,
  showCaption = false,
  columns,
  rows,
  rowKey,
  highlight,
  className,
}: {
  caption: string
  showCaption?: boolean
  columns: [Column<Row>, ...Column<Row>[]]
  rows: Row[]
  rowKey: (row: Row) => Key
  highlight?: (row: Row) => boolean
  className?: string
}) {
  const place = ({ align }: Column<Row>) => (align === 'end' ? 'text-end' : 'text-start')
  const cell = (column: Column<Row>) =>
    cx(
      'px-4 py-3',
      column.wide && 'max-tablet:hidden',
      column.nowrap && 'whitespace-nowrap',
      column.strong ? 'type-body-md-strong' : 'type-body-md',
      place(column),
      column.align === 'end' && 'tabular-nums',
    )
  const [first, ...others] = columns
  return (
    <div
      role="region"
      aria-label={caption}
      tabIndex={0}
      className={cx('overflow-x-auto border border-default', moreToSee, className)}
    >
      <table className="w-full border-collapse">
        <caption className={showCaption ? 'px-4 pt-4 pb-2 text-start type-heading-sm' : 'sr-only'}>
          {caption}
        </caption>
        <thead>
          <tr className="border-b border-strong text-muted">
            {columns.map((column) => (
              <th
                key={column.label}
                scope="col"
                className={cx(
                  'px-4 py-3 type-label-md whitespace-nowrap',
                  column.wide && 'max-tablet:hidden',
                  place(column),
                )}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              className={cx(
                'border-b border-default last:border-b-0',
                highlight?.(row)
                  ? 'bg-brand text-on-brand'
                  : 'transition-[background-color] duration-hover hover:bg-quiet-hover',
              )}
            >
              <th scope="row" className={cell(first)}>
                {first.cell(row)}
              </th>
              {others.map((column) => (
                <td key={column.label} className={cell(column)}>
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
