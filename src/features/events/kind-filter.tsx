import { FilterChip } from '@/components/filter-chip'
import type { EventKind } from './event'

const kinds: Record<string, EventKind[]> = {
  Workshops: ['workshop'],
  Contests: ['hackathon', 'ctf', 'games'],
  Talks: ['talk'],
}

/** "All", and every other word that is not a kind, keeps the whole list. */
export const ofKind = <T extends { kind: EventKind | null }>(list: T[], chosen: string) => {
  const wanted = kinds[chosen]
  return wanted ? list.filter(({ kind }) => kind && wanted.includes(kind)) : list
}

export function KindFilter({
  chosen,
  onChoose,
  more = [],
}: {
  chosen: string
  onChoose: (name: string) => void
  more?: string[]
}) {
  return (
    <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
      {['All', ...Object.keys(kinds), ...more].map((name) => (
        <FilterChip key={name} selected={name === chosen} onClick={() => onChoose(name)}>
          {name}
        </FilterChip>
      ))}
    </div>
  )
}
