import 'server-only'
import { madeAt } from '@/lib/made-at'
import type { ArenaEvent } from './arena'
import { dristiNow, firstBoard, ownHackathons } from './queries'
import { rankHackathon, type Ranked } from './ranked'
import { arenaStage } from './stage'

const mostOver = 3

/** Every contest with teams, in Dristi and outside. The newest three that are over, in case nothing is on. */
export async function leaderboards() {
  const [{ festival }, own, overview, now] = await Promise.all([
    dristiNow(),
    ownHackathons(),
    firstBoard('overview'),
    madeAt(),
  ])
  const all: ArenaEvent[] = [...(festival?.arenas ?? []), ...own.filter((one) => !one.cancelled)]
  const at = (stage: string) => all.filter((event) => arenaStage(event, now) === stage)
  const withTeams = (events: ArenaEvent[]) =>
    Promise.all(
      events.map(async (event): Promise<{ event: ArenaEvent; teams: Ranked[] }> => {
        if (!event.isOwn) return { event, teams: overview[event.arena] }
        const teams = rankHackathon(await firstBoard(`own-${event.slug}`))
        return { event, teams: teams.filter(({ points }) => points > 0).slice(0, 5) }
      }),
    )
  const [next = null] = at('before').sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const over = at('over').sort((a, b) => b.endsAt.localeCompare(a.endsAt))
  return {
    on: await withTeams(at('on')),
    over: await withTeams(over.slice(0, mostOver)),
    next,
  }
}
