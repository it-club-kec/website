import { Tabs } from '@/components/tabs'
import { isAllowed, type Allowed, type Staff } from '@/lib/auth/staff'

export const lifeRights = { right: ['pages', 'events'] } satisfies Allowed

/** Pictures, albums and the photos on Home are one place. Everybody sees only the parts they can use. */
export function MediaTabs({
  staff,
  current,
}: {
  staff: Staff
  current: 'Pictures' | 'Albums' | 'Life in the club'
}) {
  const items = [
    { label: 'Pictures', href: '/dashboard/media' as const },
    ...(isAllowed(staff, { right: 'events' })
      ? [{ label: 'Albums', href: '/dashboard/albums' as const }]
      : []),
    ...(isAllowed(staff, lifeRights)
      ? [{ label: 'Life in the club', href: '/dashboard/media/home' as const }]
      : []),
  ]
  return items.length > 1 && <Tabs label="Parts of Media" items={items} current={current} />
}
