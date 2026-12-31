import type { Metadata } from 'next'
import { Breadcrumb } from '@/components/breadcrumb'
import { Box } from '@/components/dashboard/box'
import { Numbers } from '@/components/dashboard/numbers'
import { staffPage } from '@/components/dashboard/staff-page'
import { ExternalLink } from '@/components/link'
import { arenaNames } from '@/features/dristi/arena'
import { arenaPage } from '@/features/scores/addresses'
import { ConnectButton } from '@/features/scores/connect-button'
import { arenaOr404 } from '@/features/scores/festivals'
import { pointLines } from '@/features/scores/lines'
import { PointLines } from '@/features/scores/point-lines'
import { PointsButton } from '@/features/scores/points-dialog'
import { repositoryOf } from '@/features/scores/repositories'
import { RepositoryFacts } from '@/features/scores/repository-facts'
import { teamOr404 } from '@/features/scores/teams'
import { TeamHead } from '@/features/scores/team-tools'
import { rightNow } from '@/lib/made-at'
import { formatMoment } from '@/lib/time'

export const metadata: Metadata = { title: 'Team' }
export const instant = false

export default staffPage<PageProps<'/dashboard/dristi/[event]/teams/[team]'>>(
  { right: 'scores' },
  async ({ params, staff }) => {
    const arena = await arenaOr404(params)
    const team = await teamOr404(arena.id, (await params).team, arena.isByCommits)
    const now = await rightNow()
    const [lines, repository] = await Promise.all([
      pointLines({ team: team.id }, staff, 500),
      arena.arena === 'hackathon' ? repositoryOf(team.id, arena, now) : null,
    ])
    const { members, points, place, blocked } = team
    return (
      <>
        <Breadcrumb
          trail={[
            {
              label: arena.festival ? arenaNames[arena.arena] : arena.title,
              href: arenaPage(arena.id),
            },
          ]}
          current={<span className="wrap-anywhere">{team.name}</span>}
        />
        <TeamHead
          team={team}
          arena={arena.arena}
          text={`${arenaNames[arena.arena]}, registered ${formatMoment(team.created_at)}`}
        >
          {!arena.isByCommits && <PointsButton team={{ id: team.id, name: team.name }} main />}
        </TeamHead>
        <Numbers
          figures={[
            arena.isByCommits
              ? { label: 'Commits', value: blocked ? '-' : points, text: 'During the event' }
              : { label: 'Points', value: blocked ? '-' : points, text: 'All lines together' },
            {
              label: 'Place',
              value: place ?? '-',
              text: blocked ? 'Hidden while the team is blocked' : 'On the board now',
            },
            { label: 'People', value: team.people, text: `Up to ${arena.teamSize} in a team` },
          ]}
        />
        <div className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[42fr_25fr]">
          <div className="grid grid-cols-1 gap-6">
            {!arena.isByCommits && (
              <Box title="Points">
                <PointLines lines={lines} event={arena.id} />
              </Box>
            )}
            {arena.arena === 'hackathon' && (
              <Box
                title="Repository"
                side={
                  <ConnectButton
                    team={{ id: team.id, name: team.name }}
                    repository={repository?.name ?? null}
                    isByCommits={arena.isByCommits}
                  />
                }
              >
                <RepositoryFacts
                  repository={repository}
                  isByCommits={arena.isByCommits}
                  now={now}
                />
              </Box>
            )}
          </div>
          <Box title="People">
            {members.length === 0 && <p className="type-body-md text-muted">No names are saved.</p>}
            <ul>
              {members.map(({ id, name, email }, index) => (
                <li
                  key={id}
                  className="flex flex-wrap items-center justify-between gap-x-4 border-b border-default py-3 wrap-anywhere last:border-b-0"
                >
                  <span className="min-w-0 type-label-lg">
                    {name}
                    {index === 0 && <span className="type-body-sm text-muted"> (team leader)</span>}
                  </span>
                  {email && (
                    <ExternalLink look="inline" href={`mailto:${email}`} className="min-w-0">
                      {email}
                    </ExternalLink>
                  )}
                </li>
              ))}
            </ul>
            <p className="type-body-sm text-muted">
              Only people who look after the scores see these names. They are deleted 12 months
              after the event.
            </p>
          </Box>
        </div>
      </>
    )
  },
)
