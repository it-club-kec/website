import { problemWords, type Problem } from '@/lib/markdown/article'
import { Alert } from '../alert'

const most = 30

/** What could not come along from a file or from pasted text, and where. */
export function Problems({
  problems,
  hasLines,
  onClose,
}: {
  problems: Problem[]
  /** Pasted text has no lines to name. */
  hasLines: boolean
  onClose?: () => void
}) {
  if (problems.length === 0) return null
  return (
    <Alert tone="warning" title="Look at these parts" live onClose={onClose}>
      <ul className="grid gap-1 type-body-sm">
        {problems.slice(0, most).map(({ kind, line, detail }, index) => (
          <li key={index}>
            {hasLines && <strong className="font-semibold">Line {line}: </strong>}
            {problemWords[kind]}
            {detail && <span className="text-muted"> ({detail})</span>}
          </li>
        ))}
        {problems.length > most && <li>And {problems.length - most} more.</li>}
      </ul>
    </Alert>
  )
}
