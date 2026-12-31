import { clubData, JsonLd } from '@/app/json-ld'
import { pageMetadata } from '@/app/metadata'
import { cacheLife } from 'next/cache'
import { Suspense } from 'react'
import { WatchingYak } from '@/components/art/watching-yak'
import { Yak } from '@/components/art/yak'
import { ButtonLink } from '@/components/button'
import { PlainStrip } from '@/components/cards/home-strip'
import { DiscordBand } from '@/components/cards/discord-band'
import { EmptySection } from '@/components/cards/empty-section'
import { BlogCard, GuideCard, GuideRow } from '@/components/cards/post-cards'
import { Mark } from '@/components/layout/logo'
import { pages } from '@/components/layout/nav'
import { NoticeSpot } from '@/components/layout/notice-spot'
import { SectionHeading } from '@/components/layout/section-heading'
import { FirstOpening } from '@/components/motion/first-opening'
import { HomeOpening } from '@/components/motion/home-opening'
import { opening } from '@/components/motion/opening'
import { Reveal } from '@/components/motion/reveal'
import { ScrollCue } from '@/components/motion/scroll-cue'
import { publishedEvents } from '@/features/events/queries'
import { upcoming } from '@/features/events/timeline'
import { ComingUp, StripNow } from '@/features/home/clock-parts'
import { ClubLife, ClubLifeNow, TeamLater, TeamNow } from '@/features/home/people-parts'
import { JoinBand } from '@/features/joining/join-band'
import { publishedPosts } from '@/features/posts/queries'
import { currentNotices, footerLinks, homeStrip, siteSettings } from '@/features/site/queries'
import { life } from '@/lib/cache'
import { cx } from '@/lib/cx'

export const metadata = pageMetadata({ path: '/' })

/** More events than the page shows, because some may be over before it is built again. */
async function soon() {
  'use cache'
  cacheLife(life.clock)
  const builtAt = Date.now()
  return { builtAt, events: upcoming(await publishedEvents(), builtAt).slice(0, 8) }
}

const section = 'page-width grid grid-cols-1 gap-8 section-space tablet:gap-10'

function Hero() {
  return (
    <HomeOpening>
      <FirstOpening />
      <section data-theme="dark" className="relative overflow-clip bg-canvas text-default">
        <Mark
          main="fill-neutral-800 tablet:fill-(--kec-bg-brand)"
          accent="fill-(--kec-bg-brand)"
          className={cx(
            'absolute top-0 -right-8 w-[min(62vw,22rem)] tablet:-right-18 tablet:w-105 desktop:right-0 desktop:w-175',
            opening.mark,
          )}
        />
        {/* Smaller screens have no room for it beside the headline. */}
        <div className="absolute right-0 bottom-0 overflow-clip pr-70 max-desktop:hidden">
          <div className={opening.yak}>
            <WatchingYak className="-mb-1.5 w-100" />
          </div>
        </div>
        <div className="relative page-width flex flex-col items-start gap-8 pt-20 pb-5 tablet:pt-28.5 desktop:pt-30.5 desktop:pb-7">
          <h1
            className={cx(
              'w-full type-display-xl max-desktop:text-[min(19vw,7.5rem)] max-desktop:leading-[1.02]',
              opening.headline,
            )}
          >
            Build.
            <br />
            Innovate.
            <br />
            Lead.
          </h1>
          <p className={cx('max-w-110 type-body-lg text-muted', opening.text)}>
            Workshops, hackathons and projects run by students. Beginners are welcome.
          </p>
          {/* Loading the code of both pages early would take Home over its limit of 170 kB. */}
          <div
            className={cx(
              'grid w-full grid-cols-[repeat(auto-fit,minmax(min(10rem,100%),1fr))] gap-3 max-tablet:max-w-110 max-tablet:*:px-4! tablet:flex tablet:gap-4',
              opening.actions,
            )}
          >
            <ButtonLink href={pages.join.href} prefetch={false} iconAfter="arrow-forward">
              Join the club
            </ButtonLink>
            <ButtonLink href={pages.events.href} prefetch={false} variant="secondary">
              See events
            </ButtonLink>
          </div>
          <div className={cx('mt-2.5 tablet:mt-3.5', opening.cue)}>
            <ScrollCue to="coming-up" />
          </div>
        </div>
      </section>
    </HomeOpening>
  )
}

export default async function HomePage() {
  const [{ builtAt, events }, guides, articles, strip, settings, notices, { social }] =
    await Promise.all([
      soon(),
      publishedPosts('guide'),
      publishedPosts('article'),
      homeStrip(),
      siteSettings(),
      currentNotices(),
      footerLinks(),
    ])
  // With few guides the newest articles fill the row.
  const more = guides.length ? articles.slice(0, Math.max(0, 3 - guides.length)) : []
  return (
    <>
      <JsonLd data={clubData({ place: settings.place, links: social.map(({ href }) => href) })} />
      <Hero />
      {strip ? (
        <StripNow builtAt={builtAt} strip={strip} events={events} settings={settings} />
      ) : (
        <PlainStrip />
      )}

      <section
        id="coming-up"
        className="page-width grid grid-cols-1 gap-8 pt-(--kec-layout-section) outline-none tablet:gap-10"
      >
        <SectionHeading
          title="Coming up"
          link={events.length ? { label: 'See all', href: pages.events.href } : undefined}
        />
        <ComingUp
          builtAt={builtAt}
          events={events}
          empty={<EmptySection kind="events" href={settings.discordUrl} heading="h3" />}
        />
      </section>

      <Reveal>
        <section className={section}>
          <SectionHeading
            title="Learn it by building it"
            link={{ label: 'All guides', href: pages.guides.href }}
          />
          {guides.length ? (
            <div className="grid grid-cols-1 gap-4">
              <div
                className={cx(
                  'grid grid-cols-1 gap-6 tablet:grid-cols-2 [&_article>:first-child]:aspect-[411/245] max-tablet:[&>:not(:first-child)]:hidden tablet:max-desktop:[&>:nth-child(3)]:hidden',
                  guides.length + more.length > 2 && 'desktop:grid-cols-3',
                )}
              >
                {guides.slice(0, 3).map((guide) => (
                  <GuideCard key={guide.slug} post={guide} />
                ))}
                {more.map((article) => (
                  <BlogCard key={article.slug} post={article} />
                ))}
              </div>
              <div className="grid grid-cols-1 gap-4 tablet:hidden">
                {guides.slice(1, 3).map((guide) => (
                  <GuideRow key={guide.slug} post={guide} />
                ))}
              </div>
            </div>
          ) : (
            <EmptySection
              kind="guides"
              heading="h3"
              href={pages.guides.href}
              button="Go to the guides"
            />
          )}
        </section>
      </Reveal>

      <Reveal className="bg-subtle">
        <section className={section}>
          <SectionHeading
            title="Life in the club"
            link={{ label: 'All photos', href: pages.gallery.href }}
          />
          <Suspense fallback={<ClubLife />}>
            <ClubLifeNow />
          </Suspense>
        </section>
      </Reveal>

      <Suspense fallback={<TeamLater />}>
        <TeamNow />
      </Suspense>

      <DiscordBand href={settings.discordUrl} />
      <JoinBand title="Bring a laptop and a question" text="Joining takes two minutes." />

      {notices.map(({ button, ...notice }) => (
        <NoticeSpot
          key={notice.id}
          notice={{ ...notice, buttonLabel: button?.label ?? null, link: button?.href ?? null }}
          art={<Yak pose="send" />}
        />
      ))}
    </>
  )
}
