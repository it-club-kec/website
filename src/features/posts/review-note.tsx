import type { ReactNode } from 'react'
import { Badge } from '@/components/badge'
import { Icon } from '@/components/icon'
import { cx } from '@/lib/cx'
import { noteLooks, type Note } from './review'

const answers = { done: 'Done', used: 'Better words used', kept: 'Kept as it was' }

/** One note of a reviewer. `children` are its buttons, size "md". */
export function ReviewNote({
  note: { kind, words, better, reviewer, answer },
  done = answer !== null,
  children,
}: {
  note: Note
  done?: boolean
  children?: ReactNode
}) {
  const { label, tone } = noteLooks[kind]
  return (
    <div
      role="group"
      aria-label={`${label}, note from ${reviewer || 'a reviewer'}`}
      className={cx(
        'grid grid-cols-1 gap-3 border border-default p-4 text-start type-body-md whitespace-pre-line wrap-anywhere',
        done ? 'bg-quiet-hover' : 'bg-surface',
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={tone}>{label}</Badge>
        <span className="min-w-0 grow type-body-sm text-muted">{reviewer}</span>
        {done && (
          <span className="inline-flex items-center gap-1 type-body-sm">
            {answer ? answers[answer] : <span className="sr-only">Nothing to do</span>}
            <Icon name="check-circle" />
          </span>
        )}
      </div>
      <p>{words}</p>
      {better && (
        <div className="grid grid-cols-1 gap-1 bg-quiet-hover p-3">
          <p className="type-body-sm text-muted">Better words</p>
          <p>{better}</p>
        </div>
      )}
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  )
}
