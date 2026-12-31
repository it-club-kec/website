'use client'

import type { Route } from 'next'
import { usePathname, useRouter } from 'next/navigation'
import { useTransition, type ComponentProps } from 'react'
import { FilterChipLink } from '../filter-chip'
import { ListSearch } from './list-search'
import { MonthSelect } from './month-select'

export type ListFilter = { show?: string; label: string }

/** The filters and the search of a list. They stand in the address as `show`, `q` and `when`. */
export function ListTools({
  filters,
  filtersLabel,
  show,
  months,
  when,
  'data-tour': tour,
  ...search
}: {
  filters?: ListFilter[]
  filtersLabel?: string
  show?: string
  /** The months to jump to, like '2027-02'. Left out where a list is short. */
  months?: string[]
  when?: string
  'data-tour'?: string
} & Omit<ComponentProps<typeof ListSearch>, 'pending' | 'onWords' | 'filters' | 'aside'>) {
  const router = useRouter()
  const path = usePathname()
  const [pending, start] = useTransition()
  const address = (show: string | undefined, q: string, month = when) => {
    const query = new URLSearchParams({
      ...(show && { show }),
      ...(month && { when: month }),
      ...(q && { q }),
    }).toString()
    return `${path}${query && `?${query}`}` as Route
  }
  return (
    <ListSearch
      {...search}
      pending={pending}
      onWords={(q) => start(() => router.replace(address(show, q), { scroll: false }))}
      aside={
        months && (months.length > 1 || when)
          ? (q, onLeave) => (
              <MonthSelect
                months={months}
                when={when}
                onWhen={(month) => {
                  onLeave()
                  start(() => router.push(address(show, q, month ?? ''), { scroll: false }))
                }}
              />
            )
          : undefined
      }
      filters={
        filters &&
        ((q, onLeave) => (
          <nav aria-label={filtersLabel} data-tour={tour} className="min-w-0">
            <ul className="flex flex-wrap gap-2">
              {filters.map((filter) => (
                <li key={filter.label}>
                  <FilterChipLink
                    selected={filter.show === show}
                    href={address(filter.show, q)}
                    onNavigate={onLeave}
                    prefetch={false}
                  >
                    {filter.label}
                  </FilterChipLink>
                </li>
              ))}
            </ul>
          </nav>
        ))
      }
    />
  )
}
