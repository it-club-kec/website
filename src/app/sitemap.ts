import type { MetadataRoute } from 'next'
import { arenas } from '@/features/dristi/arena'
import { dristiNow, firstBoard } from '@/features/dristi/queries'
import { publishedEvents } from '@/features/events/queries'
import { publishedAlbums } from '@/features/gallery/queries'
import { clubYears } from '@/features/people/queries'
import { publishedPosts } from '@/features/posts/queries'
import { publishedPages } from '@/features/site/queries'
import { siteUrl } from '@/lib/public-env'
import { publicPages } from './public-pages'

type Item = { slug: string; changedAt?: string }
const below = (folder: string, items: Item[]) =>
  items.map(({ slug, changedAt }) => ({ path: `${folder}/${slug}`, changedAt }))

/**
 * What search engines may find. The reads give only what is published, so nothing planned is in it.
 * A date stands only where we know when the words changed: a wrong one makes Google ignore all.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [years, { festival }, board, events, guides, articles, albums, written] = await Promise.all(
    [
      clubYears(),
      dristiNow(),
      firstBoard('ctf'),
      publishedEvents(),
      publishedPosts('guide'),
      publishedPosts('article'),
      publishedAlbums(),
      publishedPages(),
    ],
  )
  const found: { path: string; changedAt?: string }[] = [
    // First, because the page "privacy" of the staff has a date and the fixed address has none.
    ...below('', written),
    { path: '' },
    ...Object.values(publicPages),
    // The newest year is the page /team itself.
    ...below('/team', years.slice(1)),
    ...arenas.map((arena) => ({ path: `/dristi/${arena}` })),
    ...(festival?.arenas.length ? [{ path: '/dristi/register' }] : []),
    ...(festival?.arenas.length ? below('/dristi/ctf', board?.challenges ?? []) : []),
    ...below(
      '/events',
      events.map(({ slug, updatedAt }) => ({ slug, changedAt: updatedAt })),
    ),
    ...below('/guides', guides),
    ...below('/blog', articles),
    ...below('/gallery', albums),
  ]
  return found
    .filter(({ path }, index) => found.findIndex((other) => other.path === path) === index)
    .map(({ path, changedAt }) => ({
      url: `${siteUrl}${path}`,
      ...(changedAt && { lastModified: changedAt }),
    }))
}
