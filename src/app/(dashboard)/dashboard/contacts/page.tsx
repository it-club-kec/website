import type { Metadata, Route } from 'next'
import { redirect } from 'next/navigation'
import { ButtonLink } from '@/components/button'
import { EmptyBox } from '@/components/dashboard/empty-box'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { FilterChipLink } from '@/components/filter-chip'
import { Pagination } from '@/components/pagination'
import { filters, isFilter, type Filter } from '@/features/contacts/contact'
import { ContactTable } from '@/features/contacts/contact-table'
import { ListButtons } from '@/features/contacts/list-buttons'
import { atOnce, contactCounts, contactList } from '@/features/contacts/queries'
import { SearchPeople } from '@/features/contacts/search-people'
import { contactSteps } from '@/features/tour/steps/contacts'

export const metadata: Metadata = { title: 'Contacts' }
export const instant = false

type Props = PageProps<'/dashboard/contacts'>

function address(show: Filter, page = 1) {
  const search = new URLSearchParams({
    ...(show !== 'all' && { show }),
    ...(page > 1 && { page: String(page) }),
  }).toString()
  return `/dashboard/contacts${search && `?${search}`}` as Route
}

export default staffPage<Props>({ right: 'contacts' }, async ({ searchParams }) => {
  const { show: wanted, page: asked } = await searchParams
  const show = isFilter(wanted) ? wanted : 'all'
  const page = typeof asked === 'string' && /^[1-9]\d{0,3}$/.test(asked) ? Number(asked) : 1
  const [counts, { people, total }] = await Promise.all([
    contactCounts(),
    contactList(show, '', page),
  ])
  if (page > 1 && people.length === 0) redirect(address(show))
  const isEmpty = counts.all.people === 0
  return (
    <>
      <PageHead
        title="Contacts"
        text="People who said yes to news about events and hackathons."
        tour={contactSteps.list}
      >
        <ButtonLink href="/dashboard/contacts/import" variant="secondary" size="md">
          Import a list
        </ButtonLink>
        <ButtonLink href="/dashboard/contacts/invite" size="md">
          Invite people
        </ButtonLink>
      </PageHead>
      {!isEmpty && (
        <nav aria-label="Which people" data-tour="contact-groups" className="flex flex-wrap gap-2">
          {(Object.keys(filters) as Filter[]).map((filter) => (
            <FilterChipLink
              key={filter}
              selected={filter === show}
              href={address(filter)}
              prefetch={false}
            >
              {filters[filter]} {counts[filter].people}
            </FilterChipLink>
          ))}
        </nav>
      )}
      {isEmpty ? (
        <>
          <ListButtons canDownload={false} />
          <EmptyBox
            title="No contacts yet"
            text="People get here with the box in our forms. You can also import a list."
          />
        </>
      ) : (
        <SearchPeople key={show} show={show} buttons={<ListButtons canDownload />}>
          {people.length > 0 ? (
            <ContactTable people={people} />
          ) : (
            <EmptyBox title="Nobody here" text="Try another group." />
          )}
          <Pagination
            label="Pages of contacts"
            page={page}
            pages={Math.ceil(total / atOnce)}
            href={(to) => address(show, to)}
          />
        </SearchPeople>
      )}
      <p className="type-body-sm text-muted">
        Everybody can leave the list with one press in any email. After two years without a tick or
        a sign-up, a person is removed by itself.
      </p>
    </>
  )
})
