import { pageMetadata } from '@/app/metadata'
import { Accordion } from '@/components/accordion'
import { Badge } from '@/components/badge'
import { Blocks } from '@/components/blocks'
import { TextLink } from '@/components/link'
import { AnswerCard } from '@/features/dristi/answer-card'
import { slim } from '@/features/dristi/arena'
import { arenaOf } from '@/features/dristi/arena-screen'
import { challengeBySlug, firstBoard } from '@/features/dristi/queries'
import { categoryName, count } from '@/features/dristi/words'
import { MovedOrNotFound } from '@/features/site/moved'
import { siteSettings } from '@/features/site/queries'
import { madeAt } from '@/lib/made-at'

type Props = PageProps<'/dristi/ctf/[challenge]'>

export const ensureStatic = 'navigation'
export const instant = false

/** Next wants at least one address, and before the event no challenge is open. */
export async function generateStaticParams() {
  const challenges = (await firstBoard('ctf'))?.challenges ?? []
  return challenges.length
    ? challenges.map(({ slug }) => ({ challenge: slug }))
    : [{ challenge: 'none' }]
}

export async function generateMetadata({ params }: Props) {
  const { challenge: slug } = await params
  const challenge = await challengeBySlug(slug)
  if (!challenge) return { title: 'Page not found', robots: { index: false } }
  const { title, category, points } = challenge
  return pageMetadata({
    title,
    description: `A ${categoryName(category)} challenge for ${count(points, 'point')} at Dristi, the festival of the clubs of Kathmandu Engineering College.`,
    path: `/dristi/ctf/${slug}`,
  })
}

export default async function ChallengePage({ params }: Props) {
  const { challenge: slug } = await params
  const [challenge, event, first, now, { flagsOn }] = await Promise.all([
    challengeBySlug(slug),
    arenaOf('ctf'),
    firstBoard('ctf'),
    madeAt(),
    siteSettings(),
  ])
  if (!challenge || !event) return <MovedOrNotFound path={`/dristi/ctf/${slug}`} />

  const { id, title, category, points, closesAt, blocks, hints } = challenge
  return (
    <div className="page-width flex flex-col gap-10 section-space desktop:flex-row desktop:items-start desktop:justify-between desktop:gap-20">
      <div className="grid w-full max-w-190 min-w-0 grid-cols-1 justify-items-start gap-6">
        <TextLink href="/dristi/ctf" prefetch={false} arrow={false}>
          Back to the board
        </TextLink>
        <Badge tone="accent">
          {categoryName(category)}, {count(points, 'point')}
        </Badge>
        <h1 className="w-full type-display-xl wrap-anywhere">{title}</h1>
        {blocks.length > 0 && (
          <div className="w-full">
            <Blocks blocks={blocks} />
          </div>
        )}
        {hints.length > 0 && (
          <div className="w-full">
            {hints.map(({ id: hint, body }, index) => (
              <Accordion key={hint} question={`Hint ${index + 1}`}>
                <p className="whitespace-pre-line wrap-anywhere">{body}</p>
              </Accordion>
            ))}
          </div>
        )}
      </div>
      <div className="w-full desktop:w-110 desktop:shrink-0">
        <AnswerCard
          event={slim(event)}
          first={first}
          madeAt={now}
          flagsOn={flagsOn}
          challenge={{ id, slug, points, closesAt }}
        />
      </div>
    </div>
  )
}
