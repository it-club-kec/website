import { cx } from '@/lib/cx'

export type Figure = { label: string; value: string | number; text: string }

/** A row of large numbers. On a phone two stand next to each other. */
export function Numbers({ figures }: { figures: Figure[] }) {
  return (
    <dl
      className={cx(
        'grid grid-cols-[repeat(auto-fit,minmax(min(8.5rem,100%),1fr))] gap-3 tablet:gap-4 desktop:auto-cols-fr desktop:grid-flow-col desktop:grid-cols-none',
        figures.length === 4 && 'tablet:max-desktop:grid-cols-2',
      )}
    >
      {figures.map(({ label, value, text }) => (
        <div
          key={label}
          className="grid content-start gap-2 border border-default bg-surface p-[min(1.5rem,5vw)]"
        >
          <dt className="type-label-md text-muted">{label}</dt>
          <dd className="type-heading-xl tabular-nums">{value}</dd>
          <dd className="type-body-sm text-muted">{text}</dd>
        </div>
      ))}
    </dl>
  )
}
