import type { ReactNode } from 'react'
import { byMonth } from '@/lib/months'
import { ContentList } from './content-list'

/** A long list, with the name of the month above its lines. */
export function MonthGroups<Row>({
  label,
  rows,
  dayOf,
  'data-tour': tour,
  children,
}: {
  label: string
  rows: Row[]
  dayOf: (row: Row) => string
  'data-tour'?: string
  children: (row: Row) => ReactNode
}) {
  return (
    <div data-tour={tour} className="grid grid-cols-1 gap-8">
      {byMonth(rows, dayOf).map(({ month, name, rows }) => (
        <section key={month} aria-label={name} className="grid grid-cols-1 gap-3">
          <h2 className="type-heading-sm">{name}</h2>
          <ContentList label={`${label}, ${name}`}>{rows.map(children)}</ContentList>
        </section>
      ))}
    </div>
  )
}
