import { FilterChipLink } from '@/components/filter-chip'
import { listAddress, topicsOf, type Section } from './lists'
import { themeName, type PostSummary } from './post'

/** So few that everybody sees them at once, and choosing would only be in the way. */
export const few = 3

/** Each topic is a page of its own, built ahead, so filtering needs no JavaScript and can be shared as a link. */
export function TopicLinks({
  section,
  posts,
  selected,
}: {
  section: Section
  posts: PostSummary[]
  selected: string
}) {
  return (
    <nav aria-label="Topics">
      <ul className="flex flex-wrap gap-2">
        {topicsOf(posts).map((topic) => (
          <li key={topic}>
            <FilterChipLink
              href={listAddress(section, topic)}
              selected={topic === selected}
              scroll={false}
            >
              {themeName(topic)}
            </FilterChipLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
