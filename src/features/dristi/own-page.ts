import { pageMetadata } from '@/app/metadata'
import { withSwitch } from './registration'
import { ownHackathons } from './queries'
import { siteSettings } from '@/features/site/queries'

/** A hackathon outside Dristi with teams of its own. */
export async function ownHackathon(slug: string) {
  const [all, { registrationOn }] = await Promise.all([ownHackathons(), siteSettings()])
  const event = all.find((one) => one.slug === slug)
  return event ? withSwitch(event, registrationOn) : null
}

/** Next wants at least one. */
export async function ownParams() {
  const all = await ownHackathons()
  return all.length ? all.map(({ slug }) => ({ slug })) : [{ slug: 'none' }]
}

export async function ownMetadata(
  slug: string,
  page: 'board' | 'register' | 'repository',
  words: (title: string) => { title: string; description: string },
) {
  const event = await ownHackathon(slug)
  if (!event) return { title: 'Page not found', robots: { index: false } }
  return pageMetadata({
    ...words(event.title),
    path: `/events/${slug}/${page}`,
    picture: event.cover,
  })
}
