import { pageMetadata } from '@/app/metadata'
import { publicPages } from '@/app/public-pages'
import { DiscordBand } from '@/components/cards/discord-band'
import { AboutDristi } from '@/features/dristi/about-dristi'
import { slim } from '@/features/dristi/arena'
import { ArenaCard } from '@/features/dristi/arena-card'
import { EventWords } from '@/features/dristi/event-words'
import { Faq } from '@/features/dristi/faq'
import { ComingHero, FestivalHero } from '@/features/dristi/festival-hero'
import { OverviewBoards } from '@/features/dristi/overview-boards'
import { Plan, planOf } from '@/features/dristi/plan'
import { dristiNow, firstBoard, type Festival } from '@/features/dristi/queries'
import { withSwitch } from '@/features/dristi/registration'
import { festivalStage } from '@/features/dristi/stage'
import { SubNav } from '@/features/dristi/sub-nav'
import { siteSettings } from '@/features/site/queries'
import { madeAt } from '@/lib/made-at'

export async function generateMetadata() {
  const { festival, coming } = await dristiNow()
  return pageMetadata({
    ...publicPages.dristi,
    title: coming?.name ?? festival?.name ?? publicPages.dristi.title,
    picture: coming || festival?.isSecret ? undefined : festival?.event.cover,
  })
}

const section = 'page-width grid grid-cols-1 gap-8 section-space tablet:gap-10'

export default async function DristiPage() {
  const [{ festival, coming }, { registrationOn, discordUrl }, board, now] = await Promise.all([
    dristiNow(),
    siteSettings(),
    firstBoard('overview'),
    madeAt(),
  ])
  const isCounting = festival?.isSecret && !coming
  const more = (
    <>
      <Faq festival={coming ? null : festival} discordUrl={discordUrl} now={now} />
      <DiscordBand
        href={discordUrl}
        title="Join Discord for the fastest updates"
        text={
          festival && !coming
            ? 'The date, the events and the start of sign-up stand there first. It is also the place to find a team.'
            : 'News stands there first. It is also the place to ask a question and to find people for a team.'
        }
      />
    </>
  )
  if (coming || !festival || isCounting) {
    return (
      <>
        {coming && <ComingHero coming={coming} discordUrl={discordUrl} />}
        {isCounting && (
          <FestivalHero
            {...{ festival: slimFestival(festival), arenas: [], hasPlan: false }}
            {...{ discordUrl, madeAt: now }}
          />
        )}
        <AboutDristi />
        {more}
      </>
    )
  }
  const arenas = festival.arenas.map((event) => withSwitch(slim(event), registrationOn))
  const days = planOf(festival)
  const isOn = festivalStage({ ...festival.event, arenas }, now).is === 'on'
  const plan = <Plan days={days} madeAt={now} />
  return (
    <>
      <SubNav current="Overview" />
      <FestivalHero
        festival={slimFestival(festival)}
        arenas={arenas}
        hasPlan={days.length > 0}
        discordUrl={discordUrl}
        madeAt={now}
      />
      {arenas.length > 0 && (
        <section className={section}>
          <h2 className="type-heading-xl">Pick your arena</h2>
          <div className="grid grid-cols-1 gap-4 tablet:gap-6 desktop:grid-cols-3">
            {arenas.map((event) => (
              <ArenaCard key={event.arena} event={event} />
            ))}
          </div>
        </section>
      )}
      {!isOn && plan}
      {arenas.length > 0 && (
        <section
          id="boards"
          className={`${section} scroll-mt-20 outline-none ${isOn ? 'pt-0' : ''}`}
        >
          <OverviewBoards arenas={arenas} first={board} madeAt={now} />
        </section>
      )}
      {isOn && plan}
      <EventWords blocks={festival.event.blocks} title={`About ${festival.name}`} />
      <AboutDristi />
      {more}
    </>
  )
}

const slimFestival = ({
  name,
  countdown,
  isSecret,
  event: { summary, startsAt, endsAt },
}: Festival) => ({
  ...{ name, countdown, isSecret },
  ...{ summary, startsAt, endsAt },
})
