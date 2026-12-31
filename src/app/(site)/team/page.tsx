import { pageMetadata } from '@/app/metadata'
import { publicPages } from '@/app/public-pages'
import { clubYear, clubYears } from '@/features/people/queries'
import { TeamScreen } from '@/features/people/team-screen'

export const metadata = pageMetadata(publicPages.team)

export default async function TeamPage() {
  const [newest] = await clubYears()
  return <TeamScreen team={newest ? await clubYear(newest.slug) : null} />
}
