import { slim } from '@/features/dristi/arena'
import { ownHackathon, ownMetadata, ownParams } from '@/features/dristi/own-page'
import { RegisterScreen } from '@/features/dristi/register-screen'
import { TeamPage } from '@/features/dristi/team-page'
import { MovedOrNotFound } from '@/features/site/moved'
import { siteSettings } from '@/features/site/queries'
import { madeAt } from '@/lib/made-at'

type Props = PageProps<'/events/[slug]/register'>

export const ensureStatic = 'navigation'
export const instant = false
export const generateStaticParams = ownParams

export const generateMetadata = async ({ params }: Props) =>
  ownMetadata((await params).slug, 'register', (title) => ({
    title: `Register a team: ${title}`,
    description: `Register your team for ${title}, a hackathon of KEC IT Club. You do not need an account, only a team name.`,
  }))

export default async function OwnRegisterPage({ params }: Props) {
  const { slug } = await params
  const event = await ownHackathon(slug)
  if (!event) return <MovedOrNotFound path={`/events/${slug}/register`} />
  const [{ registrationOn }, now] = await Promise.all([siteSettings(), madeAt()])
  return (
    <TeamPage
      title={
        <>
          Register <br />a team
        </>
      }
      intro={
        <>
          <p>For {event.title}. You do not need an account.</p>
          <p>
            You get a team code.
            {event.isByCommits &&
              ' When the hackathon starts, you use it to add your GitHub repository.'}
          </p>
        </>
      }
    >
      <RegisterScreen arenas={[slim(event)]} isOn={registrationOn} madeAt={now} />
    </TeamPage>
  )
}
