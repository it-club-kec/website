import type { Route } from 'next'
import { FilterChipLink } from '@/components/filter-chip'
import { arenaNames, type Arena } from '@/features/dristi/arena'
import { Breadcrumb } from '@/components/breadcrumb'
import { arenaPage, festivalPage } from './addresses'
import type { StaffArena } from './festivals'

/** The festival, then its events. A part that has no event yet is chosen on the page of the festival. */
export function ArenaNav({
  event: { festival, parts, title },
  current,
}: {
  event: Pick<StaffArena, 'festival' | 'parts' | 'title'>
  current: Arena | 'festival'
}) {
  if (!festival) {
    return <Breadcrumb trail={[{ label: 'Hackathons', href: festivalPage() }]} current={title} />
  }
  const links: { key: string; label: string; href: Route }[] = [
    { key: 'festival', label: 'Dristi', href: festivalPage(festival.id) },
    ...parts.map(({ arena, id }) => ({
      key: arena,
      label: arenaNames[arena],
      href: arenaPage(id),
    })),
  ]
  return (
    <nav aria-label="Parts of Dristi">
      <ul className="flex flex-wrap gap-2">
        {links.map(({ key, label, href }) => (
          <li key={key}>
            <FilterChipLink href={href} selected={key === current}>
              {label}
            </FilterChipLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
