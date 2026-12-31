import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ButtonLink } from '@/components/button'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { arenaPage } from '@/features/scores/addresses'
import { ArenaNav } from '@/features/scores/arena-nav'
import { arenaOr404 } from '@/features/scores/festivals'
import { MatchList } from '@/features/scores/match-list'
import { matchesOf } from '@/features/scores/matches'
import { teamsOf } from '@/features/scores/teams'

export const metadata: Metadata = { title: 'Matches' }
export const instant = false

export default staffPage<PageProps<'/dashboard/dristi/[event]/matches'>>(
  { right: 'scores' },
  async ({ params }) => {
    const event = await arenaOr404(params)
    const { id, arena } = event
    if (arena !== 'games') notFound()
    const [matches, teams] = await Promise.all([matchesOf(id), teamsOf(id)])
    return (
      <>
        <PageHead
          title="Matches"
          text="A win gives 3 points. The public board follows within a minute."
        >
          <ButtonLink href={arenaPage(id)} variant="secondary" size="md">
            Teams
          </ButtonLink>
        </PageHead>
        <ArenaNav event={event} current="games" />
        <MatchList
          event={id}
          matches={matches}
          teams={teams.filter(({ blocked }) => !blocked).map(({ id, name }) => ({ id, name }))}
        />
      </>
    )
  },
)
