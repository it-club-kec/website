import { eventBySlug, publishedEvents } from '@/features/events/queries'
import { albumBySlug, publishedAlbums } from '@/features/gallery/queries'
import { clubLife } from '@/features/home/queries'
import { clubYear, clubYears } from '@/features/people/queries'
import { postBySlug, publishedPosts } from '@/features/posts/queries'
import {
  currentNotices,
  footerLinks,
  homeStrip,
  pageBySlug,
  publishedPages,
  redirects,
  siteSettings,
} from '@/features/site/queries'

const each = <T extends { slug: string }, R>(items: T[], open: (slug: string) => Promise<R>) =>
  Promise.all(items.map(({ slug }) => open(slug)))

/** Everything the public pages can ask for: each list, then each item in it. */
export async function everyRead() {
  const [events, guides, articles, years, pages, albums] = await Promise.all([
    publishedEvents(),
    publishedPosts('guide'),
    publishedPosts('article'),
    clubYears(),
    publishedPages(),
    publishedAlbums(),
  ])
  const [event, guide, article, year, page, album] = await Promise.all([
    each(events, eventBySlug),
    each(guides, (slug) => postBySlug('guide', slug)),
    each(articles, (slug) => postBySlug('article', slug)),
    each(years, clubYear),
    each(pages, pageBySlug),
    each(albums, albumBySlug),
  ])
  return {
    lists: { events, guides, articles, years, pages, albums },
    items: {
      events: event,
      guides: guide,
      articles: article,
      years: year,
      pages: page,
      albums: album,
    },
    notices: await currentNotices(),
    strip: await homeStrip(),
    settings: await siteSettings(),
    footer: await footerLinks(),
    redirects: await redirects(),
    clubLife: await clubLife(),
  }
}

/** Opens the same slug in every place that takes one. */
export const openEverywhere = (slug: string) =>
  Promise.all([
    eventBySlug(slug),
    postBySlug('guide', slug),
    postBySlug('article', slug),
    clubYear(slug),
    pageBySlug(slug),
    albumBySlug(slug),
  ])
