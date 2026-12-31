import { redirect } from 'next/navigation'
import { pageMetadata } from '@/app/metadata'
import { Badge } from '@/components/badge'
import { EmptySection } from '@/components/cards/empty-section'
import { LiveBadge } from '@/components/cards/live-badge'
import { PageTop } from '@/components/layout/page-top'
import { TextLink } from '@/components/link'
import { addressesOf } from '@/features/dristi/arena'
import { leaderboards } from '@/features/dristi/leaderboards'
import { RankList } from '@/features/dristi/rank-list'
import { formatMoment, formatShortDay } from '@/lib/time'

export const metadata = pageMetadata({
  title: 'Leaderboards',
  description:
    'Who is winning at KEC IT Club: the live boards of the hackathon, the CTF, the games and every other contest with teams.',
  path: '/leaderboards',
})

/** One contest is on: its board. Otherwise a list, with what is on first. */
export default async function LeaderboardsPage() {
  const { on, next, over } = await leaderboards()
  if (on.length === 1) redirect(addressesOf(on[0]!.event).board)
  const shown = on.length > 0 ? on : over
  const intro =
    on.length > 0
      ? 'These contests are on right now.'
      : next
        ? `Nothing is on right now. Next: ${next.title}, ${formatMoment(next.startsAt)}.`
        : 'Nothing is on right now.'
  return (
    <>
      <PageTop title="Leaderboards" intro={intro} />
      <div className="page-width grid grid-cols-1 gap-12 pb-(--kec-layout-section)">
        {shown.length === 0 && <EmptySection kind="scores" href="/events" />}
        {shown.map(({ event, teams }) => (
          <section key={event.id} className="grid grid-cols-1 gap-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <h2 className="min-w-0 type-heading-xl wrap-anywhere">{event.title}</h2>
              {on.length > 0 ? (
                <LiveBadge>Live</LiveBadge>
              ) : (
                <Badge>Ended {formatShortDay(event.endsAt)}</Badge>
              )}
              <TextLink href={addressesOf(event).board} prefetch={false} className="ml-auto">
                Full board<span className="sr-only"> of {event.title}</span>
              </TextLink>
            </div>
            {teams.length > 0 ? (
              <RankList label={`The first teams of ${event.title}`} teams={teams} />
            ) : (
              <p className="border-y border-default py-6 text-muted">
                No scores yet. The board fills up by itself.
              </p>
            )}
          </section>
        ))}
      </div>
    </>
  )
}
