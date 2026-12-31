import type { Route } from 'next'
import { slim } from '@/features/dristi/arena'
import { arenaMetadata, arenaOf, NotPlanned } from '@/features/dristi/arena-screen'
import { CtfLive } from '@/features/dristi/ctf-live'
import { emptyChallenges, emptyScores } from '@/features/dristi/empty-boards'
import { firstBoard } from '@/features/dristi/queries'
import { SubNav } from '@/features/dristi/sub-nav'
import { madeAt } from '@/lib/made-at'

export const generateMetadata = () => arenaMetadata('ctf')

export default async function CtfPage() {
  const [event, first, now] = await Promise.all([arenaOf('ctf'), firstBoard('ctf'), madeAt()])
  return (
    <>
      <SubNav current="CTF" />
      {event ? (
        <CtfLive
          event={slim(event)}
          first={first}
          madeAt={now}
          empty={emptyScores(event)}
          locked={emptyChallenges(`/events/${event.slug}` as Route)}
        />
      ) : (
        <NotPlanned arena="ctf" />
      )}
    </>
  )
}
