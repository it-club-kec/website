import { pageMetadata } from '@/app/metadata'
import { publicPages } from '@/app/public-pages'
import { Mark } from '@/components/layout/logo'
import { JoinScreen } from '@/features/joining/join-screen'
import { interests, semesters, usualClosedText } from '@/features/joining/schema'
import { siteSettings } from '@/features/site/queries'

export const metadata = pageMetadata(publicPages.join)

export default async function JoinPage() {
  const { joiningOpen, joiningClosedText, discordUrl, formsOn } = await siteSettings()
  return (
    <div className="overflow-clip">
      <div className="relative page-width section-space">
        <Mark
          main="fill-(--kec-border-default)"
          accent="fill-(--kec-bg-brand)"
          className="pointer-events-none absolute top-105 -left-30 w-160 max-desktop:hidden"
        />
        <JoinScreen
          joiningOpen={joiningOpen}
          closedText={joiningClosedText || usualClosedText}
          discordUrl={discordUrl}
          formsOn={formsOn}
          semesters={semesters.map((value) => ({ value, label: `Semester ${value}` }))}
          interests={Object.entries(interests).map(([value, label]) => ({ value, label }))}
        />
      </div>
    </div>
  )
}
