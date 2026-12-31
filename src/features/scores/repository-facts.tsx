import { Alert } from '@/components/alert'
import { Badge } from '@/components/badge'
import { ExternalLink } from '@/components/link'
import { Hours } from '@/features/dristi/hours'
import { amount, formatAgo } from '@/lib/time'
import type { TeamRepository } from './repositories'

export const onGitHub = (name: string) => `https://github.com/${name}`

export function HeardBadge({ isHeard }: { isHeard: boolean }) {
  return isHeard ? (
    <Badge tone="success">Messages arrive</Badge>
  ) : (
    <Badge tone="warning">No message yet</Badge>
  )
}

export function RepositoryFacts({
  repository,
  isByCommits,
  now,
}: {
  repository: TeamRepository | null
  isByCommits: boolean
  now: number
}) {
  if (!repository) {
    return (
      <p className="type-body-md text-muted">
        No repository yet. Ask the team for the link and connect it.
      </p>
    )
  }
  const { name, isHeard, commits, pushes, hours, lastAt, latest } = repository
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <ExternalLink look="inline" href={onGitHub(name)} className="min-w-0 wrap-anywhere">
          github.com/{name}
        </ExternalLink>
        <HeardBadge isHeard={isHeard} />
      </div>
      {isHeard ? (
        <div className="flex flex-wrap items-end justify-between gap-4">
          <p className="min-w-0 type-body-md">
            {amount(commits, 'commit')}
            {!isByCommits && ` and ${amount(pushes, 'push', 'pushes')}`} during the event.
            {lastAt && (
              <span className="block type-body-sm text-muted">
                {isByCommits ? 'Last commit' : 'Last message'}: {formatAgo(lastAt, now)}
              </span>
            )}
          </p>
          <Hours hours={hours} />
        </div>
      ) : (
        <p className="type-body-md text-muted">
          {isByCommits
            ? 'We look at it every minute while the hackathon is on. If this stays, the link is wrong or the repository is not public.'
            : 'Ask the team to push something. If nothing shows here after a minute, the link is wrong or GitHub does not send messages for this repository.'}
        </p>
      )}
      {latest.length > 0 && (
        <ul aria-label="Latest commits">
          {latest.map(({ id, message, files, received_at }) => (
            <li
              key={id}
              className="flex flex-wrap items-center justify-between gap-x-4 border-t border-default py-3"
            >
              <div className="min-w-0 flex-1 basis-40 wrap-anywhere">
                <p className="type-label-lg">{message || 'No message'}</p>
                <p className="type-body-sm text-muted">{formatAgo(received_at, now)}</p>
              </div>
              {files > 0 && <span className="type-code text-muted">{amount(files, 'file')}</span>}
            </li>
          ))}
        </ul>
      )}
      {!isByCommits && (
        <Alert tone="warning" title="Commits are not a score">
          They show that a team works. The judges decide about the points.
        </Alert>
      )}
    </>
  )
}
