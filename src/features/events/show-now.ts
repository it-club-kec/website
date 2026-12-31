import 'server-only'
import { clearCache, refresh, tags } from '@/lib/cache'

/** The public pages show a change with the next visit. `slugs` are the new address and the old one. */
export function showNow(...slugs: string[]) {
  const events = [...new Set(slugs)].map((slug) => tags.event(slug))
  // The menu takes the name of the festival from its event.
  clearCache(tags.events(), tags.opening(), tags.redirects(), tags.dristi(), ...events)
  refresh()
}
