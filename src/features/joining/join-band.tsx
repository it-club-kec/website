import { ButtonLink } from '@/components/button'
import { pages } from '@/components/layout/nav'
import { siteSettings } from '@/features/site/queries'

/** `text` is for the time when joining is open. */
export async function JoinBand({ title, text }: { title: string; text: string }) {
  const { joiningOpen } = await siteSettings()
  return (
    <section data-theme="light" className="bg-brand text-on-brand">
      <div className="page-width flex flex-col items-start gap-8 section-space tablet:flex-row tablet:items-center">
        <div className="grid w-full min-w-0 grid-cols-1 gap-2">
          <h2 className="type-display-lg">{title}</h2>
          <p className="type-body-lg">
            {joiningOpen ? text : 'Joining is closed right now. We can tell you when it opens.'}
          </p>
        </div>
        <ButtonLink href={pages.join.href} iconAfter="arrow-forward">
          {joiningOpen ? 'Join the club' : 'Tell me when it opens'}
        </ButtonLink>
      </div>
    </section>
  )
}
