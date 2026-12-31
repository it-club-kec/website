import type { Route } from 'next'
import Link from 'next/link'
import { tabLook } from '@/components/tabs'
import { arenaNames, arenas } from './arena'
import { dristiNow } from './queries'

const items = [
  { label: 'Overview', href: '/dristi' },
  ...arenas.map((arena) => ({ label: arenaNames[arena], href: `/dristi/${arena}` as Route })),
] as const

/** Each page loads its code after a press. Loaded early, the four together go over the limit of 170 kB. */
export async function SubNav({ current }: { current: string }) {
  const { festival } = await dristiNow()
  if (!festival?.arenas.length) return null
  return (
    <nav aria-label="Dristi" className="border-b border-default bg-canvas">
      <ul className="page-width -mb-px flex flex-wrap max-tablet:[--tab-space:min(0.625rem,2vw)] tablet:gap-x-6">
        {items.map(({ label, href }) => (
          <li key={href}>
            <Link
              href={href}
              prefetch={false}
              aria-current={label === current ? 'page' : undefined}
              className={tabLook(label === current)}
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
