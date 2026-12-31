import { pageMetadata } from '@/app/metadata'
import { clubYear, clubYears } from '@/features/people/queries'
import { TeamScreen } from '@/features/people/team-screen'
import { westernYear } from '@/features/people/year-name'
import { MovedOrNotFound } from '@/features/site/moved'

type Props = PageProps<'/team/[year]'>

export const ensureStatic = 'navigation'
export const instant = false

export async function generateStaticParams() {
  const years = await clubYears()
  return years.length ? years.map(({ slug }) => ({ year: slug })) : [{ year: 'none' }]
}

export async function generateMetadata({ params }: Props) {
  const { year } = await params
  const [team, [newest]] = await Promise.all([clubYear(year), clubYears()])
  if (!team) return { title: 'Page not found' }
  return pageMetadata({
    title: `Team ${team.name} (${westernYear(year)})`,
    description: `The students who ran KEC IT Club in ${westernYear(year)}.`,
    path: team.slug === newest?.slug ? '/team' : `/team/${year}`,
  })
}

export default async function TeamOfYearPage({ params }: Props) {
  const { year } = await params
  const team = await clubYear(year)
  if (!team) return <MovedOrNotFound path={`/team/${year}`} />
  return <TeamScreen team={team} />
}
