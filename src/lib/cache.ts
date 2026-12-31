import { setTimeout as wait } from 'node:timers/promises'
import { refresh as buildPageAgain, revalidateTag, updateTag } from 'next/cache'
import { after } from 'next/server'
import type { PostKind } from '@/features/posts/post'
import { acting } from './db/acting'

const minute = 60
const hour = 60 * minute
const week = 7 * 24 * hour

/**
 * How long public content is kept. After `revalidate` the next visitor still gets the old page and
 * starts a new one. After `expire` the next visitor waits, and gets an error when the database is
 * off. Hence a week: pages stay open through a long outage. Saving refreshes by tag at once.
 * A page is kept as long as the shortest life in it.
 */
export const life = {
  /** For what changes with the clock, where nobody saves anything: a planned post, seats, notices. */
  clock: { stale: 5 * minute, revalidate: minute, expire: week },
  /** For what changes only when someone saves it. */
  edits: { stale: 5 * minute, revalidate: hour, expire: week },
  /** For albums and the team: a photo that was taken down is gone within an hour, tag or no tag. */
  faces: { stale: 5 * minute, revalidate: minute, expire: hour },
}

/**
 * Names of everything that is cached. Queries set them, and staff actions pass the same ones to
 * `clearCache` after saving. A list and one item have separate names, so saving an event needs both
 * `events()` and `event(slug)`, and the old slug too when it changed.
 */
export const tags = {
  events: () => 'events',
  event: (slug: string) => `event:${slug}`,
  posts: (kind: PostKind) => `posts:${kind}`,
  post: (kind: PostKind, slug: string) => `post:${kind}:${slug}`,
  /** Every year and every person. Changing one person can show in several years. */
  people: () => 'people',
  year: (slug: string) => `year:${slug}`,
  pages: () => 'pages',
  page: (slug: string) => `page:${slug}`,
  notices: () => 'notices',
  homeStrip: () => 'home-strip',
  site: () => 'site-settings',
  redirects: () => 'redirects',
  albums: () => 'albums',
  /** Which photos staff chose for "Life in the club" on Home. */
  clubLife: () => 'club-life',
  album: (slug: string) => `album:${slug}`,
  /** Everything that shows an uploaded picture. Needed when one becomes ready, changes or is deleted. */
  media: () => 'media',
  /** When the festival opens. Its events wait for it, so everything with their dates hangs on this. */
  opening: () => 'opening',
  /** The festival, its teams, challenges and scores. The browser asks for the boards itself. */
  dristi: () => 'dristi',
}

/** For an action: the open page shows the change. A tool of an AI has no page, and Next would refuse it there. */
export function refresh() {
  if (!acting.getStore()) buildPageAgain()
}

const forgetNow = (name: string) => revalidateTag(name, { expire: 0 })

/** Longer than a page waits for one answer of the database, which is 8 seconds (`fetchInTime`). */
const longestBuild = 10_000

/**
 * For an action, after it saved: the next visitor gets a new page. Every name is cleared twice. Next
 * dates a page when it is finished, so one that read the old words just before the save and was
 * finished just after it counts as new. Without the second time it would stay as long as its `life`.
 */
export function clearCache(...names: string[]) {
  // Next allows `updateTag` only in an action, and a tool of an AI is a normal request.
  const forget = acting.getStore() ? forgetNow : updateTag
  for (const name of names) forget(name)
  after(async () => {
    await wait(longestBuild)
    for (const name of names) forgetNow(name)
  })
}
