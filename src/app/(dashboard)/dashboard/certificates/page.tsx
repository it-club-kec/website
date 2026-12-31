import type { Metadata } from 'next'
import { ButtonLink } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { EmptyBox } from '@/components/dashboard/empty-box'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { DateTile } from '@/components/date-tile'
import { FilterChipLink } from '@/components/filter-chip'
import { listOf, newGroup, signaturesPage } from '@/features/certificates/addresses'
import { byMonth, type Chip, chips } from '@/features/certificates/group'
import { GroupList, GroupRow } from '@/features/certificates/group-row'
import { eventsWithout, groupsOf, groupYears } from '@/features/certificates/queries'
import { SearchGroups } from '@/features/certificates/search-groups'
import { certificateSteps } from '@/features/tour/steps/certificates'
import { amount } from '@/lib/time'
import { adminOnly, isAllowed } from '@/lib/auth/staff'

export const metadata: Metadata = { title: 'Certificates' }
export const instant = false

export default staffPage<PageProps<'/dashboard/certificates'>>(
  { right: 'certificates' },
  async ({ searchParams, staff }) => {
    const asked = await searchParams
    const chip = typeof asked.kind === 'string' && asked.kind in chips ? (asked.kind as Chip) : null
    const [years, open] = await Promise.all([groupYears(), eventsWithout()])
    const year = years.find((one) => String(one) === asked.year) ?? years[0]
    return (
      <>
        <PageHead
          title="Certificates"
          text="Make them, send them all at once and see who got one."
          tour={certificateSteps.list}
        >
          {isAllowed(staff, adminOnly) && (
            <ButtonLink href={signaturesPage} size="md" variant="secondary">
              Signatures
            </ButtonLink>
          )}
          <ButtonLink href={newGroup()} size="md">
            New certificates
          </ButtonLink>
        </PageHead>
        {open.length > 0 && (
          <Box title="Still without certificates" data-tour="certificates-missing">
            <ul className="grid gap-4">
              {open.map(({ id, title, startsAt, came }) => (
                <li key={id} className="flex flex-wrap items-center gap-4">
                  <DateTile at={startsAt} className="opacity-64" />
                  <div className="min-w-0 flex-1 basis-40 wrap-anywhere">
                    <h3 className="type-label-lg">{title}</h3>
                    <p className="type-body-sm text-muted">
                      {amount(came, 'person', 'people')} came.{' '}
                      {came === 1 ? 'The name is' : 'Their names are'} ready.
                    </p>
                  </div>
                  <ButtonLink href={newGroup(id)} size="md">
                    Make certificates<span className="sr-only"> for {title}</span>
                  </ButtonLink>
                </li>
              ))}
            </ul>
          </Box>
        )}
        {years.length === 0 ? (
          <EmptyBox
            title="No certificates yet"
            text="Pick a design, add the names, and everybody gets their own."
          >
            <ButtonLink href={newGroup()}>New certificates</ButtonLink>
          </EmptyBox>
        ) : (
          <SearchGroups>
            <Groups chip={chip} year={year ?? 0} years={years} />
          </SearchGroups>
        )}
      </>
    )
  },
)

async function Groups({ chip, year, years }: { chip: Chip | null; year: number; years: number[] }) {
  const groups = await groupsOf({ year })
  const shown = chip ? groups.filter(chips[chip].has) : groups
  const used = (Object.keys(chips) as Chip[]).filter((key) => groups.some(chips[key].has))
  return (
    <>
      {used.length > 1 && (
        <nav aria-label="Which certificates">
          <ul className="flex flex-wrap gap-2">
            <li>
              <FilterChipLink href={listOf({ year })} selected={!chip}>
                All
              </FilterChipLink>
            </li>
            {used.map((key) => (
              <li key={key}>
                <FilterChipLink href={listOf({ kind: key, year })} selected={chip === key}>
                  {chips[key].label}
                </FilterChipLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {byMonth(shown).map(([month, list]) => (
        <section key={month} data-tour="certificate-groups" className="grid gap-4">
          <h2 className="type-heading-sm">{month}</h2>
          <GroupList label={month}>
            {list.map((group) => (
              <GroupRow key={group.id} group={group} />
            ))}
          </GroupList>
        </section>
      ))}
      {shown.length === 0 && <p className="text-muted">There is nothing of this kind in {year}.</p>}
      {years.length > 1 && (
        <nav aria-label="Years">
          <ul className="flex flex-wrap gap-2">
            {years.map((one) => (
              <li key={one}>
                <FilterChipLink href={listOf({ year: one })} selected={one === year}>
                  {one}
                </FilterChipLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  )
}
