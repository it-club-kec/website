import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Alert } from '@/components/alert'
import { Badge } from '@/components/badge'
import { ButtonLink } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { EmptyBox } from '@/components/dashboard/empty-box'
import { Numbers } from '@/components/dashboard/numbers'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { ExternalLink, TextLink } from '@/components/link'
import { Hours } from '@/features/dristi/hours'
import { arenaPage } from '@/features/scores/addresses'
import { ArenaNav } from '@/features/scores/arena-nav'
import { ConnectButton } from '@/features/scores/connect-button'
import { arenaOr404 } from '@/features/scores/festivals'
import { repositoriesOf } from '@/features/scores/repositories'
import { HeardBadge, onGitHub } from '@/features/scores/repository-facts'
import { env } from '@/lib/env'
import { rightNow } from '@/lib/made-at'
import { amount, formatAgo, formatMoment } from '@/lib/time'

export const metadata: Metadata = { title: 'Repositories' }
export const instant = false

export default staffPage<PageProps<'/dashboard/dristi/[event]/repositories'>>(
  { right: 'scores' },
  async ({ params }) => {
    const event = await arenaOr404(params)
    if (event.arena !== 'hackathon') notFound()
    const now = await rightNow()
    const teams = await repositoriesOf(event, now)
    const heard = teams.filter(({ repository }) => repository?.isHeard)
    const sum = (what: 'commits' | 'pushes') =>
      teams.reduce((all, { repository }) => all + (repository?.[what] ?? 0), 0)
    const last = teams
      .flatMap(({ repository }) => repository?.lastAt ?? [])
      .sort()
      .at(-1)
    const silent = teams.length - heard.length
    return (
      <>
        <PageHead
          title="Hackathon repositories"
          text={`Commits count from ${formatMoment(event.startsAt)} to ${formatMoment(event.endsAt)}.`}
        >
          <ButtonLink href={arenaPage(event.id)} size="md">
            {event.isByCommits ? 'Teams' : 'Score teams'}
          </ButtonLink>
        </PageHead>
        <ArenaNav event={event} current="hackathon" />
        {!event.isByCommits && !env.GITHUB_WEBHOOK_SECRET && (
          <Alert tone="warning" title="The website does not hear GitHub yet">
            The secret for messages from GitHub is missing. The person who looks after the website
            has to set it. Until then no commit arrives.
          </Alert>
        )}
        {event.isByCommits && (
          <Alert title="Teams add their repository themselves">
            They do it with their team code while the hackathon is on. You can also do it here for
            them, at any time. The repository must be public, and only its main branch counts.
          </Alert>
        )}
        {teams.length === 0 ? (
          <EmptyBox title="No teams yet" text="Their repositories show up here.">
            <ButtonLink href={arenaPage(event.id)}>Open the teams</ButtonLink>
          </EmptyBox>
        ) : (
          <>
            <Numbers
              figures={[
                {
                  label: 'Connected',
                  value: `${heard.length} of ${teams.length}`,
                  text: silent > 0 ? `${amount(silent, 'team')} to ask` : 'Every team',
                },
                { label: 'Commits', value: sum('commits'), text: 'During the event' },
                {
                  label: event.isByCommits ? 'Last commit' : 'Pushes',
                  value: event.isByCommits ? (last ? formatAgo(last, now) : '-') : sum('pushes'),
                  text: event.isByCommits
                    ? 'We look every minute'
                    : last
                      ? `Last message: ${formatAgo(last, now)}`
                      : 'No message yet',
                },
              ]}
            />
            <Box title="Repositories">
              <ul>
                {teams.map(({ id, name, blocked, repository }) => (
                  <li
                    key={id}
                    className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-default py-4 last:border-b-0 last:pb-0"
                  >
                    <div className="min-w-0 flex-1 basis-48 wrap-anywhere">
                      <TextLink
                        look="inline"
                        href={arenaPage(event.id, 'teams', id)}
                        className="type-label-lg"
                      >
                        {name}
                      </TextLink>
                      <p className="type-body-sm text-muted">
                        {repository ? (
                          <ExternalLink look="inline" href={onGitHub(repository.name)}>
                            github.com/{repository.name}
                          </ExternalLink>
                        ) : (
                          'No repository yet'
                        )}
                      </p>
                    </div>
                    {blocked && <Badge tone="danger">Blocked</Badge>}
                    {repository?.isHeard ? (
                      <>
                        <Hours hours={repository.hours} />
                        <p className="type-body-sm">
                          {amount(repository.commits, 'commit')}
                          {!event.isByCommits && `, ${amount(repository.pushes, 'push', 'pushes')}`}
                          {repository.lastAt && (
                            <span className="block text-muted">
                              {formatAgo(repository.lastAt, now)}
                            </span>
                          )}
                        </p>
                      </>
                    ) : (
                      repository && <HeardBadge isHeard={false} />
                    )}
                    <ConnectButton
                      team={{ id, name }}
                      repository={repository?.name ?? null}
                      isByCommits={event.isByCommits}
                    />
                  </li>
                ))}
              </ul>
            </Box>
          </>
        )}
      </>
    )
  },
)
