import type { ListedEvent } from '@/features/events/queries'
import { signUpNow } from '@/features/registration/sign-up-now'
import type { PostKind, PostSummary } from '@/features/posts/post'
import { siteLink } from '@/lib/links'
import type { Picture } from '@/lib/picture'
import { nepalTime } from '@/lib/time'
import { sharePicture } from './metadata'
import { about, club, otherName, publicPages } from './public-pages'

type Value = string | number | Thing | Value[] | undefined
type Thing = { '@type': string; [name: string]: Value }

const home = siteLink('/')
const clubItself: Thing = {
  '@type': 'Organization',
  '@id': `${home}#club`,
  name: club,
  url: home,
  logo: new URL('/art/logo.png', home).href,
}
const pictureLink = (picture: Picture) => new URL(sharePicture(picture).url, home).href

/** Facts for search engines and AI. They must also stand on the page, so never add a guess here. */
export function JsonLd({ data }: { data: Thing[] }) {
  const text = JSON.stringify({ '@context': 'https://schema.org', '@graph': data })
  // "<" could end the script, and people write these words. JSON reads \u003c as the same letter.
  const safe = text.replaceAll('<', '\\u003c')
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safe }} />
}

/** For the home page. Google takes the name of the site from `WebSite`. */
export const clubData = ({ place, links }: { place: string; links: string[] }): Thing[] => [
  {
    '@type': 'WebSite',
    name: club,
    alternateName: otherName,
    url: home,
    inLanguage: 'en',
    publisher: { '@type': 'Organization', '@id': `${home}#club` },
  },
  {
    ...clubItself,
    alternateName: otherName,
    description: about,
    parentOrganization: { '@type': 'CollegeOrUniversity', name: 'Kathmandu Engineering College' },
    address: place
      ? { '@type': 'PostalAddress', streetAddress: place, addressCountry: 'NP' }
      : undefined,
    sameAs: links.length ? links : undefined,
  },
]

type EventFacts = Pick<
  ListedEvent,
  | 'slug'
  | 'title'
  | 'summary'
  | 'place'
  | 'startsAt'
  | 'endsAt'
  | 'cover'
  | 'registration'
  | 'cancelled'
>

/** "Online" is no address. When a place says more than that word, only its words are sure. */
function whereIs(place: string, page: string): Value {
  if (!place) return undefined
  if (/^online\W*$/i.test(place)) return { '@type': 'VirtualLocation', name: place, url: page }
  if (/\b(online|zoom|discord|google meet|livestream)\b/i.test(place)) return place
  return { '@type': 'Place', name: place, address: place }
}

/** The site knows no price and shows no older date, so neither is here. `isOn` is the switch for sign-up. */
export function eventData(event: EventFacts, now: number, isOn: boolean): Thing {
  const { slug, title, summary, cover, registration, cancelled } = event
  const page = siteLink(`/events/${slug}`)
  const { state, canSend } = signUpNow(event, now, isOn)
  // The page shows the seats at the same moments.
  const seats = canSend || state === 'full' ? registration.seatLimit : null
  return {
    '@type': 'Event',
    name: title,
    description: summary || undefined,
    url: page,
    image: pictureLink(cover),
    startDate: nepalTime(event.startsAt),
    endDate: nepalTime(event.endsAt),
    eventStatus: `https://schema.org/${cancelled ? 'EventCancelled' : 'EventScheduled'}`,
    location: whereIs(event.place, page),
    organizer: clubItself,
    maximumAttendeeCapacity: seats ?? undefined,
    remainingAttendeeCapacity:
      seats === null ? undefined : Math.max(0, seats - registration.seatsTaken),
  }
}

export const postData = (kind: PostKind, post: PostSummary): Thing => ({
  '@type': kind === 'article' ? 'BlogPosting' : 'Article',
  headline: post.title,
  description: post.summary || undefined,
  url: siteLink(kind === 'article' ? `/blog/${post.slug}` : `/guides/${post.slug}`),
  image: pictureLink(post.cover),
  datePublished: nepalTime(post.publishedAt),
  dateModified: nepalTime(post.changedAt),
  author:
    post.author === club
      ? clubItself
      : post.author
        ? { '@type': 'Person', name: post.author }
        : undefined,
  publisher: clubItself,
})

export const questionsData = (questions: [string, string][]): Thing => ({
  '@type': 'FAQPage',
  mainEntity: questions.map(([name, text]) => ({
    '@type': 'Question',
    name,
    acceptedAnswer: { '@type': 'Answer', text },
  })),
})

/** Where a page stands: Home, the section, and the page itself. */
export function trailData(
  section: 'events' | 'guides' | 'blog' | 'gallery',
  page: { slug: string; title: string },
): Thing {
  const { title, path } = publicPages[section]
  const steps = [
    { name: 'Home', item: home },
    { name: title, item: siteLink(path) },
    { name: page.title, item: siteLink(`${path}/${page.slug}`) },
  ]
  return {
    '@type': 'BreadcrumbList',
    itemListElement: steps.map((step, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      ...step,
    })),
  }
}
