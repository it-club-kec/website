import type { Metadata, Route } from 'next'
import { ButtonLink } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { arenaNames } from '@/features/dristi/arena'
import { arenaPage, works } from '@/features/scores/addresses'
import { ArenaNav } from '@/features/scores/arena-nav'
import { arenaOr404 } from '@/features/scores/festivals'
import { pointLines } from '@/features/scores/lines'
import { PlaceList } from '@/features/scores/place-list'
import { PointLines } from '@/features/scores/point-lines'
import { TeamList } from '@/features/scores/team-list'
import { teamsOf } from '@/features/scores/teams'
import { cx } from '@/lib/cx'

export const metadata: Metadata = { title: 'Scores' }
export const instant = false

export default staffPage<PageProps<'/dashboard/dristi/[event]'>>(
  { right: 'scores' },
  async ({ params, staff }) => {
    const event = await arenaOr404(params)
    const { id, arena, teamSize, isByCommits } = event
    const [teams, lines] = await Promise.all([
      teamsOf(id, isByCommits),
      pointLines({ event: id }, staff, 15),
    ])
    const work = works[arena]
    return (
      <>
        <PageHead
          title={event.festival ? `${arenaNames[arena]} scores` : event.title}
          text="The public board follows within a minute."
        >
          {!event.festival && event.isPublished && (
            <ButtonLink
              href={`/events/${event.slug}/board` as Route}
              prefetch={false}
              variant="secondary"
              size="md"
            >
              See the board
            </ButtonLink>
          )}
          <ButtonLink href={arenaPage(id, work.path)} variant="secondary" size="md">
            {work.label}
          </ButtonLink>
        </PageHead>
        <ArenaNav event={event} current={arena} />
        <div
          className={cx(
            'grid grid-cols-1 items-start gap-6',
            teams.length > 0 && 'desktop:grid-cols-[42fr_25fr]',
          )}
        >
          {/* One place for both cases: the first team would otherwise take its new code away. */}
          <TeamList event={id} teamSize={teamSize} teams={teams} isByCommits={isByCommits} />
          {teams.length > 0 && (
            <div className="grid grid-cols-1 gap-6">
              <Box title="What visitors see">
                <PlaceList teams={teams} />
              </Box>
              {!isByCommits && (
                <Box title="Latest points">
                  <PointLines lines={lines} event={id} withTeam />
                </Box>
              )}
            </div>
          )}
        </div>
      </>
    )
  },
)
