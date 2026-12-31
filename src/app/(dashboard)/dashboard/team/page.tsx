import type { Metadata, Route } from 'next'
import { yakTones } from '@/components/art/yak-portrait'
import { ButtonLink } from '@/components/button'
import { TeamCard } from '@/components/cards/member-cards'
import { EmptyBox } from '@/components/dashboard/empty-box'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { FilterChipLink } from '@/components/filter-chip'
import { AddYear } from '@/features/people/add-year'
import { byGroup } from '@/features/people/person'
import { peopleWithoutYear, staffTeam, staffYears } from '@/features/people/staff'
import { teamRow } from '@/features/people/team-grid'
import { YearHead } from '@/features/people/year-head'

export const metadata: Metadata = { title: 'Team' }
export const instant = false

export default staffPage<PageProps<'/dashboard/team'>>(
  { right: 'pages' },
  async ({ searchParams }) => {
    const [{ year: wanted }, years, alone] = await Promise.all([
      searchParams,
      staffYears(),
      peopleWithoutYear(),
    ])
    const newest = years.find(({ isLive }) => isLive)
    const year =
      wanted === 'none' && alone.length > 0
        ? undefined
        : (years.find(({ slug }) => slug === wanted) ?? newest ?? years[0])
    const members = year ? await staffTeam(year.id) : alone
    const groups = year ? byGroup(members) : []
    const add = (
      <ButtonLink
        href={`/dashboard/team/new${year ? `?year=${year.slug}` : ''}` as Route}
        size="md"
      >
        Add a person
      </ButtonLink>
    )
    const card = (member: (typeof members)[number], index: number) => (
      <TeamCard
        key={member.id}
        member={member}
        tone={yakTones[index % yakTones.length]}
        href={`/dashboard/team/${member.personId}`}
      />
    )
    return (
      <>
        <PageHead title="Team" text="Pick a year. The order here is the order on /team.">
          {years.length > 0 && add}
        </PageHead>
        <div className="flex flex-wrap items-center gap-2">
          <nav aria-label="Years" className="contents">
            {years.map(({ slug, name, isLive }) => (
              <FilterChipLink
                key={slug}
                selected={slug === year?.slug}
                href={`/dashboard/team?year=${slug}` as Route}
                prefetch={false}
              >
                {isLive ? name : `${name}, draft`}
              </FilterChipLink>
            ))}
            {alone.length > 0 && (
              <FilterChipLink selected={!year} href="/dashboard/team?year=none" prefetch={false}>
                Without a year
              </FilterChipLink>
            )}
          </nav>
          <AddYear years={years} />
        </div>
        {year && <YearHead key={year.id} year={year} newest={newest} />}
        {!year && alone.length === 0 && (
          <EmptyBox
            title="No year yet"
            text="Add the first club year, then the people who run it."
          />
        )}
        {year && members.length === 0 && (
          <EmptyBox title="Nobody is in this year yet" text="Add the first person of the team.">
            {add}
          </EmptyBox>
        )}
        {!year && members.length > 0 && (
          <>
            <p className="text-muted">
              These people are on no page of the site. Open one to give them a year, or to delete
              them.
            </p>
            <div className={teamRow}>{members.map(card)}</div>
          </>
        )}
        {groups.map(({ group, members: people }) => (
          <section key={group} aria-label={group} className="grid grid-cols-1 gap-4">
            <h2 className="type-heading-md wrap-anywhere">{group}</h2>
            <div className={teamRow}>{people.map(card)}</div>
          </section>
        ))}
      </>
    )
  },
)
