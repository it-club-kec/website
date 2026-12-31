import type { Route } from 'next'
import { ButtonLink } from '@/components/button'
import { slim } from '@/features/dristi/arena'
import { emptyScores } from '@/features/dristi/empty-boards'
import { HackathonLive } from '@/features/dristi/hackathon-live'
import { ownHackathon, ownMetadata, ownParams } from '@/features/dristi/own-page'
import { firstBoard } from '@/features/dristi/queries'
import { RulesBand } from '@/features/dristi/rules-band'
import { MovedOrNotFound } from '@/features/site/moved'
import { madeAt } from '@/lib/made-at'

type Props = PageProps<'/events/[slug]/board'>

export const ensureStatic = 'navigation'
export const instant = false
export const generateStaticParams = ownParams

export const generateMetadata = async ({ params }: Props) =>
  ownMetadata((await params).slug, 'board', (title) => ({
    title: `Leaderboard: ${title}`,
    description: `The live leaderboard of ${title}, a hackathon of KEC IT Club. See the teams, their commits and their places.`,
  }))

export default async function OwnBoardPage({ params }: Props) {
  const { slug } = await params
  const event = await ownHackathon(slug)
  if (!event) return <MovedOrNotFound path={`/events/${slug}/board`} />
  const [first, now] = await Promise.all([firstBoard(`own-${slug}`), madeAt()])
  return (
    <HackathonLive
      event={slim(event)}
      first={first}
      madeAt={now}
      empty={emptyScores(slim(event))}
      forTeams={
        event.isByCommits && (
          <section className="page-width pt-6">
            <div className="flex flex-col items-start gap-6 border border-default p-4 tablet:flex-row tablet:items-center tablet:justify-between tablet:p-6">
              <div className="grid min-w-0 grid-cols-1 gap-1">
                <h2 className="type-heading-sm">Every commit counts</h2>
                <p className="text-muted">
                  Add the public GitHub repository of your team, so your commits show here.
                </p>
              </div>
              <ButtonLink href={`/events/${slug}/repository` as Route} className="shrink-0">
                Add your repository
              </ButtonLink>
            </div>
          </section>
        )
      }
      rules={<RulesBand slug={slug} place={event.place} />}
    />
  )
}
