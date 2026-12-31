import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'
import { eventBySlug } from '@/features/events/queries'
import { tags } from '@/lib/cache'
import { must } from '@/lib/db/must'
import { publicDb } from '@/lib/db/public'
import { cleanWords } from './words'

export type SearchResult = {
  kind: 'event' | 'guide' | 'article' | 'person' | 'page'
  /** For a person this is the club year, such as '26-27'. */
  slug: string
  title: string
  summary: string
  startsAt: string | null
  place: string | null
}

/** At most 20, the best first. One letter finds nothing. */
export async function searchSite(typed: string): Promise<SearchResult[]> {
  const words = cleanWords(typed)
  return words.length < 2 ? [] : search(words)
}

async function search(words: string): Promise<SearchResult[]> {
  'use cache'
  // Not `life`: people can type anything, so an answer is thrown away after an hour.
  cacheLife('minutes')
  cacheTag(tags.events(), tags.posts('guide'), tags.posts('article'), tags.people(), tags.pages())
  const rows = must(await publicDb.rpc('site_search', { p_text: words }))
  const found = rows.map((row) => ({
    kind: row.kind as SearchResult['kind'],
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    startsAt: row.starts_at,
    place: row.place,
  }))
  const shown = await Promise.all(
    found.map(async (result) => {
      if (result.kind !== 'event') return [result]
      const event = await eventBySlug(result.slug)
      return event && !event.hasNoDate ? [{ ...result, startsAt: event.startsAt }] : []
    }),
  )
  return shown.flat()
}
