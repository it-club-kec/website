import { FilterChipLink } from '@/components/filter-chip'
import { inboxCounts } from './queries'

const parts = {
  requests: { label: 'New members', href: '/dashboard/inbox' },
  messages: { label: 'Messages', href: '/dashboard/inbox/messages' },
  waiting: { label: 'Waiting list', href: '/dashboard/inbox/joining' },
} as const

export async function InboxTabs({ current }: { current: keyof typeof parts }) {
  const counts = await inboxCounts()
  return (
    <nav aria-label="Parts of the inbox">
      <ul className="flex flex-wrap gap-2">
        {(Object.keys(parts) as (keyof typeof parts)[]).map((part) => (
          <li key={part}>
            <FilterChipLink
              selected={part === current}
              href={parts[part].href}
              prefetch={false}
              className="tabular-nums"
            >
              {parts[part].label} {counts[part]}
            </FilterChipLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
