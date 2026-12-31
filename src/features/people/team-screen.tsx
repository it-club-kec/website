import type { Route } from 'next'
import { Yak } from '@/components/art/yak'
import { ButtonLink } from '@/components/button'
import { PageTop } from '@/components/layout/page-top'
import { SectionHeading } from '@/components/layout/section-heading'
import { StateMessage } from '@/components/layout/state-message'
import { Reveal } from '@/components/motion/reveal'
import { JoinBand } from '@/features/joining/join-band'
import { byGroup, type YearTeam } from './person'
import { clubYears } from './queries'
import { TeamGrid } from './team-grid'
import { westernYear } from './year-name'

/** One year of the club. The newest year is the page /team, the others are /team/24-25. */
export async function TeamScreen({ team }: { team: YearTeam | null }) {
  const years = await clubYears()
  const newest = years[0]?.slug
  const members = team?.members ?? []
  return (
    <>
      <PageTop
        mark
        title={
          <>
            The people <br />
            behind the club
          </>
        }
        intro={
          team?.slug === newest
            ? `${members.length > 1 ? members.length : 'Our'} students plan the events, build the tools and answer your questions.`
            : `The team of ${team?.name}, ${westernYear(team?.slug ?? '')}.`
        }
      >
        {years.length > 1 && (
          <nav aria-label="Years" className="flex flex-wrap gap-2">
            {years.toReversed().map(({ slug, name }) => (
              <ButtonLink
                key={slug}
                href={(slug === newest ? '/team' : `/team/${slug}`) as Route}
                variant={slug === team?.slug ? 'primary' : 'ghost'}
                size="md"
                aria-current={slug === team?.slug ? 'page' : undefined}
              >
                <span lang="ne">{name}</span>
              </ButtonLink>
            ))}
          </nav>
        )}
      </PageTop>

      {members.length === 0 && (
        <div className="page-width pb-(--kec-layout-section)">
          <StateMessage
            title="The names are on the way"
            text="We are putting this team together. Come back soon."
            art={<Yak pose="search" />}
          />
        </div>
      )}

      {byGroup(members).map(({ group, members: people }, row) => (
        <Reveal key={group}>
          <section className="page-width grid grid-cols-1 gap-8 pb-(--kec-layout-section) tablet:gap-10">
            <SectionHeading title={group} />
            <TeamGrid members={people} row={row} />
          </section>
        </Reveal>
      ))}

      <JoinBand
        title="Want to work with them?"
        text="Joining is open, and the form takes two minutes."
      />
    </>
  )
}
