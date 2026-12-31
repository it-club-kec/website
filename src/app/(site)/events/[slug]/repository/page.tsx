import { ownHackathon, ownMetadata, ownParams } from '@/features/dristi/own-page'
import { RepositoryForm } from '@/features/dristi/repository-form'
import { TeamPage } from '@/features/dristi/team-page'
import { MovedOrNotFound } from '@/features/site/moved'
import { madeAt } from '@/lib/made-at'

type Props = PageProps<'/events/[slug]/repository'>

export const ensureStatic = 'navigation'
export const instant = false
export const generateStaticParams = ownParams

export const generateMetadata = async ({ params }: Props) =>
  ownMetadata((await params).slug, 'repository', (title) => ({
    title: `Add your repository: ${title}`,
    description: `For the teams of ${title}: add your GitHub repository with your team code, so your commits count.`,
  }))

export default async function OwnRepositoryPage({ params }: Props) {
  const { slug } = await params
  const event = await ownHackathon(slug)
  if (!event?.isByCommits) return <MovedOrNotFound path={`/events/${slug}/repository`} />
  const { startsAt, endsAt, title } = event
  return (
    <TeamPage
      title="Add your repository"
      intro={
        <>
          <p>
            For the teams of {title}. You need your team code and a public repository on GitHub.
          </p>
          <p>
            Commits count from the start to the end of the hackathon. The board shows their messages
            to everybody, so keep passwords and private things out of them.
          </p>
          <p>You can change the repository later. Then the count starts again with the new one.</p>
        </>
      }
    >
      <RepositoryForm event={{ slug, startsAt, endsAt }} madeAt={await madeAt()} />
    </TeamPage>
  )
}
