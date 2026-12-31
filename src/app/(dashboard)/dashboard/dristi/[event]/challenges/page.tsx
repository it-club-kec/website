import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ButtonLink } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { EmptyBox } from '@/components/dashboard/empty-box'
import { Numbers } from '@/components/dashboard/numbers'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { categoryName } from '@/features/dristi/words'
import { arenaPage, challengeTile } from '@/features/scores/addresses'
import { ArenaNav } from '@/features/scores/arena-nav'
import { BringBackChallenge } from '@/features/scores/challenge-menu'
import { challengesOf, type StaffChallenge } from '@/features/scores/challenges'
import { arenaOr404 } from '@/features/scores/festivals'
import { rightNow } from '@/lib/made-at'
import { amount, formatMoment, formatTimes } from '@/lib/time'

export const metadata: Metadata = { title: 'Challenges' }
export const instant = false

export default staffPage<PageProps<'/dashboard/dristi/[event]/challenges'>>(
  { right: 'scores' },
  async ({ params }) => {
    const event = await arenaOr404(params)
    const { id, arena, title, startsAt, endsAt } = event
    if (arena !== 'ctf') notFound()
    const [{ challenges, trash }, now] = await Promise.all([challengesOf(id), rightNow()])
    const categories = [...new Set(challenges.map(({ category }) => category))]
    const add = (size: 'md' | 'lg') => (
      <ButtonLink href={arenaPage(id, 'challenges', 'new')} size={size}>
        New challenge
      </ButtonLink>
    )
    return (
      <>
        <PageHead title="CTF challenges" text={`${title}, ${formatTimes(startsAt, endsAt)}`}>
          <ButtonLink href={arenaPage(id)} variant="secondary" size="md">
            Teams
          </ButtonLink>
          {add('md')}
        </PageHead>
        <ArenaNav event={event} current={arena} />
        {challenges.length === 0 ? (
          <EmptyBox
            title="No challenges yet"
            text="A new challenge is a draft. Players see it when it is published and open."
          >
            {add('lg')}
          </EmptyBox>
        ) : (
          <>
            <Numbers figures={figures(challenges, now)} />
            <Box title="Board">
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-4">
                {categories.map((category) => (
                  <section key={category} className="grid grid-cols-1 content-start gap-2">
                    <h3 className="type-label-lg wrap-anywhere">{categoryName(category)}</h3>
                    <ul className="grid grid-cols-1 gap-2">
                      {challenges
                        .filter((challenge) => challenge.category === category)
                        .map((challenge) => (
                          <li key={challenge.id}>
                            <Tile challenge={challenge} event={id} now={now} />
                          </li>
                        ))}
                    </ul>
                  </section>
                ))}
              </div>
            </Box>
          </>
        )}
        {trash.length > 0 && (
          <Box title="Trash">
            <ul>
              {trash.map(({ id, title, category, points }) => (
                <li
                  key={id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-default py-3 last:border-b-0"
                >
                  <div className="min-w-0 wrap-anywhere">
                    <p className="type-label-lg">{title}</p>
                    <p className="type-body-sm text-muted">
                      {categoryName(category)}, {amount(points, 'point')}
                    </p>
                  </div>
                  <BringBackChallenge id={id} title={title} />
                </li>
              ))}
            </ul>
          </Box>
        )}
      </>
    )
  },
)

const isReady = ({ isPublished, hasFlag }: StaffChallenge) => isPublished && hasFlag

function figures(challenges: StaffChallenge[], now: number) {
  const ready = challenges.filter(isReady).length
  const open = challenges.filter(
    (one) => isReady(one) && Date.parse(one.opensAt) <= now && now < Date.parse(one.closesAt),
  ).length
  return [
    {
      label: 'Ready',
      value: `${ready} of ${challenges.length}`,
      text: ready === challenges.length ? 'All of them' : 'Published and with a flag',
    },
    { label: 'Open now', value: open, text: 'Teams can solve them' },
    {
      label: 'Solved',
      value: challenges.reduce((sum, { solved }) => sum + solved, 0),
      text: 'All teams together',
    },
  ]
}

function Tile({
  challenge,
  event,
  now,
}: {
  challenge: StaffChallenge
  event: number
  now: number
}) {
  const { id, title, points, solved, isPublished, hasFlag, opensAt } = challenge
  const state = !hasFlag
    ? 'No flag'
    : !isPublished
      ? 'Draft'
      : Date.parse(opensAt) > now
        ? `Opens ${formatMoment(opensAt)}`
        : `${solved} solved`
  return (
    <Link
      id={challengeTile(id)}
      href={arenaPage(event, 'challenges', id)}
      prefetch={false}
      className="grid grid-cols-1 gap-1 border border-default px-4 py-3 transition-colors duration-hover hover:border-strong hover:bg-quiet-hover active:bg-quiet-pressed"
    >
      <span className="type-heading-sm tabular-nums">
        {points}
        <span className="sr-only"> points,</span>
      </span>
      <span className="type-label-md wrap-anywhere">{title}</span>
      <span
        className={isReady(challenge) ? 'type-body-sm text-muted' : 'type-body-sm text-warning'}
      >
        {state}
      </span>
    </Link>
  )
}
