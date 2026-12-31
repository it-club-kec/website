import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Breadcrumb } from '@/components/breadcrumb'
import { Badge } from '@/components/badge'
import { Box } from '@/components/dashboard/box'
import { staffPage } from '@/components/dashboard/staff-page'
import { TextLink } from '@/components/link'
import { categoryName } from '@/features/dristi/words'
import { arenaPage } from '@/features/scores/addresses'
import { EditChallenge } from '@/features/scores/challenge-form'
import { challengeOr404, challengesOf } from '@/features/scores/challenges'
import { arenaOr404 } from '@/features/scores/festivals'
import { FlagBox } from '@/features/scores/flag-box'
import { HintBox } from '@/features/scores/hint-box'
import { rightNow } from '@/lib/made-at'
import { formatMoment } from '@/lib/time'

export const metadata: Metadata = { title: 'Challenge' }
export const instant = false

export default staffPage<PageProps<'/dashboard/dristi/[event]/challenges/[challenge]'>>(
  { right: 'scores' },
  async ({ params }) => {
    const { id: event, arena } = await arenaOr404(params)
    if (arena !== 'ctf') notFound()
    const [challenge, { challenges }, now] = await Promise.all([
      challengeOr404(event, (await params).challenge),
      challengesOf(event),
      rightNow(),
    ])
    const { id, version, hints, solves, isPublished, hasFlag, opensAt, closesAt } = challenge
    return (
      <>
        <Breadcrumb
          trail={[
            { label: 'CTF', href: arenaPage(event) },
            { label: 'Challenges', href: arenaPage(event, 'challenges') },
          ]}
          current={<span className="wrap-anywhere">{challenge.values.title}</span>}
        />
        <EditChallenge
          key={id}
          event={event}
          values={challenge.values}
          pictures={challenge.pictures}
          categories={[...new Set(challenges.map(({ category }) => categoryName(category)))]}
          challenge={{
            ...{ id, version, isPublished, solved: solves.length },
            hints: hints.filter(({ shown_at }) => Date.parse(shown_at) <= now),
            text: whenOpen(opensAt, closesAt, now),
          }}
        />
        <div className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[42fr_25fr]">
          <div className="grid grid-cols-1 gap-6">
            <FlagBox key={id} challenge={id} hasFlag={hasFlag} />
            <HintBox challenge={id} hints={hints} now={now} />
          </div>
          <Box title="Solved by" side={<Badge>{solves.length}</Badge>}>
            {solves.length === 0 ? (
              <p className="type-body-md text-muted">No team solved this yet.</p>
            ) : (
              <ol>
                {solves.map(({ id, solved_at, team }) => (
                  <li
                    key={id}
                    className="flex flex-wrap items-center justify-between gap-x-4 border-b border-default py-2 last:border-b-0"
                  >
                    <TextLink
                      look="inline"
                      href={arenaPage(event, 'teams', team.id)}
                      className="min-w-0 type-label-lg wrap-anywhere"
                    >
                      {team.name}
                    </TextLink>
                    <span className="type-body-sm text-muted">
                      {formatMoment(solved_at)}
                      {team.blocked && ', blocked'}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Box>
        </div>
      </>
    )
  },
)

function whenOpen(opensAt: string, closesAt: string, now: number) {
  if (Date.parse(opensAt) > now) return `Opens ${formatMoment(opensAt)}`
  return `${Date.parse(closesAt) > now ? 'Open until' : 'Closed since'} ${formatMoment(closesAt)}`
}
