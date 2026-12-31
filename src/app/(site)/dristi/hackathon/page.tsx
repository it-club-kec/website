import { slim } from '@/features/dristi/arena'
import { arenaMetadata, arenaOf, NotPlanned } from '@/features/dristi/arena-screen'
import { HackathonLive } from '@/features/dristi/hackathon-live'
import { emptyScores } from '@/features/dristi/empty-boards'
import { firstBoard } from '@/features/dristi/queries'
import { RulesBand } from '@/features/dristi/rules-band'
import { SubNav } from '@/features/dristi/sub-nav'
import { madeAt } from '@/lib/made-at'

export const generateMetadata = () => arenaMetadata('hackathon')

export default async function HackathonPage() {
  const [event, first, now] = await Promise.all([
    arenaOf('hackathon'),
    firstBoard('hackathon'),
    madeAt(),
  ])
  return (
    <>
      <SubNav current="Hackathon" />
      {event ? (
        <HackathonLive
          event={slim(event)}
          first={first}
          madeAt={now}
          empty={emptyScores(event)}
          rules={<RulesBand slug={event.slug} place={event.place} />}
        />
      ) : (
        <NotPlanned arena="hackathon" />
      )}
    </>
  )
}
