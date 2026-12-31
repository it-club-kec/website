import { safeLink } from '@/lib/blocks'

type Move = { from: string; to: string }

/** The old site had these. Its other pages, / and /events, kept their address. */
export const oldSite: Move[] = [{ from: '/notices', to: '/events' }]

/** One move also counts for what is right below it, such as /notices/3. Nothing for a circle or another website. */
export function newAddress(moves: Move[], path: string): string | null {
  const targets = new Map([...oldSite, ...moves].map(({ from, to }) => [from, to]))
  const seen = new Set<string>()
  let address = path
  for (;;) {
    const place = address.replace(/[?#].*/, '')
    if (seen.has(place)) return null
    seen.add(place)
    const next = targets.get(place) ?? targets.get(place.slice(0, place.lastIndexOf('/')))
    if (!next) break
    address = next
  }
  const ours = address.startsWith('/') && safeLink.safeParse(address).success
  return address !== path && ours ? address : null
}
