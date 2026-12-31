import { about, arenaPage, club, publicPages } from '@/app/public-pages'
import { arenas } from '@/features/dristi/arena'
import { dristiNow } from '@/features/dristi/queries'
import { publishedEvents, type ListedEvent } from '@/features/events/queries'
import { upcoming } from '@/features/events/timeline'
import type { PostSummary } from '@/features/posts/post'
import { publishedPosts } from '@/features/posts/queries'
import { publishedPages, siteSettings } from '@/features/site/queries'
import { siteLink } from '@/lib/links'
import { madeAt } from '@/lib/made-at'
import { oneLine } from '@/lib/plain-text'
import { formatWhen } from '@/lib/time'

type Line = { title: string; description?: string; path: `/${string}` }

/** Titles come from people. Without this, one could make a link of its own. */
const plain = (words: string) => oneLine(words).replace(/[\\[\]<>`]/g, '\\$&')

const toLine = ({ title, description, path }: Line) =>
  `- [${plain(title)}](${siteLink(path)})${description ? `: ${plain(description)}` : ''}`

const section = (name: string, lines: Line[]) =>
  lines.length ? [`## ${name}`, lines.map(toLine).join('\n')] : []

const eventLine = (event: ListedEvent): Line => {
  const { slug, title, summary, startsAt, endsAt, place, cancelled } = event
  const facts = [formatWhen(startsAt, endsAt), place].filter(Boolean)
  const description = `${cancelled ? 'Cancelled. ' : ''}${facts.join(', ')}. ${summary}`
  return { title, description, path: `/events/${slug}` }
}

const newest = (posts: PostSummary[], folder: '/guides' | '/blog') =>
  posts.slice(0, 50).map(({ slug, title, summary }): Line => ({
    title,
    description: summary,
    path: `${folder}/${slug}`,
  }))

/** A short list of the site for AI, see llmstxt.org. Every line comes from a page that is online. */
export async function GET() {
  const [{ place }, { festival }, events, guides, articles, written, now] = await Promise.all([
    siteSettings(),
    dristiNow(),
    publishedEvents(),
    publishedPosts('guide'),
    publishedPosts('article'),
    publishedPages(),
    madeAt(),
  ])
  const own = written.filter(({ slug }) => slug !== 'privacy')
  const parts = [
    `# ${club}`,
    `> ${about}`,
    'Add /text.md to the address of a guide or an article to get it as Markdown.',
    `${place && `Place: ${plain(place)}. `}All times are in Nepal time (UTC+05:45).`,
    ...section('Pages', [
      ...Object.values(publicPages),
      ...(festival?.arenas.length ? arenas.map((arena) => arenaPage(arena, festival.name)) : []),
      ...own.map(({ slug, title }): Line => ({ title, path: `/${slug}` })),
    ]),
    ...section('Coming events', upcoming(events, now).map(eventLine)),
    ...section('Guides', newest(guides, '/guides')),
    ...section('Articles', newest(articles, '/blog')),
    ...section('Lists for programs', [
      { title: 'Feed of guides and articles', path: '/feed.xml' },
      { title: 'Calendar of all events', path: '/events/calendar.ics' },
      { title: 'Sitemap with every page', path: '/sitemap.xml' },
    ]),
  ]
  return new Response(`${parts.join('\n\n')}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}
