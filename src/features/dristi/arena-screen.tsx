import { pageMetadata } from '@/app/metadata'
import { arenaPage, arenaTitles, publicPages } from '@/app/public-pages'
import { EmptySection } from '@/components/cards/empty-section'
import { LiveBadge } from '@/components/cards/live-badge'
import { Mark } from '@/components/layout/logo'
import { siteSettings } from '@/features/site/queries'
import { cx } from '@/lib/cx'
import type { Arena } from './arena'
import { arenaLooks } from './arena-card'
import { dristiNow } from './queries'
import { withSwitch } from './registration'

export async function arenaOf(arena: Arena) {
  const [{ festival }, { registrationOn }] = await Promise.all([dristiNow(), siteSettings()])
  const event = festival?.arenas.find((one) => one.arena === arena)
  return event ? withSwitch(event, registrationOn) : null
}

export async function arenaMetadata(arena: Arena) {
  const [{ festival, coming }, event] = await Promise.all([dristiNow(), arenaOf(arena)])
  return pageMetadata({
    ...arenaPage(arena, festival?.name ?? coming?.name ?? publicPages.dristi.title),
    picture: event?.cover,
  })
}

/** The page of an event that nobody planned yet, so a link in the footer or an old address still leads somewhere. */
export function NotPlanned({ arena }: { arena: Arena }) {
  const { box, art } = arenaLooks[arena]
  return (
    <>
      <section data-theme="light" className={cx('relative overflow-clip text-on-brand', box)}>
        <Mark
          main={art}
          accent="fill-neutral-900"
          className="pointer-events-none absolute -top-10 -right-3 w-60 max-tablet:hidden desktop:-right-10 desktop:w-115"
        />
        <div className="relative page-width flex flex-col items-start gap-6 py-16">
          <LiveBadge>Not planned</LiveBadge>
          <h1 className="w-full type-display-xl tablet:max-w-120 desktop:max-w-215">
            {arenaTitles[arena]}
          </h1>
        </div>
      </section>
      <section className="page-width grid grid-cols-1 gap-8 section-space">
        <h2 className="max-w-full type-heading-xl wrap-anywhere">Leaderboard</h2>
        <EmptySection kind="scores" heading="h3" href="/dristi" button="About Dristi" />
      </section>
    </>
  )
}
