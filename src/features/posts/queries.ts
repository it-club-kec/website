import 'server-only'
import type { QueryData } from '@supabase/supabase-js'
import { cacheLife, cacheTag } from 'next/cache'
import { showBlocks } from '@/lib/blocks-shown'
import { life, tags } from '@/lib/cache'
import { must } from '@/lib/db/must'
import { publicDb } from '@/lib/db/public'
import { coverPicture } from '@/lib/media'
import { isSlug } from '@/lib/slug'
import { laterOf, type Post, type PostKind, type PostSummary } from './post'

const columns = `id, slug, title, summary, theme, level, reading_minutes, author_name, by_community,
  published_at, words_changed_at,
  cover_key, cover:media(bucket, path, alt, width, height)` as const

const summaries = (kind: PostKind) => publicDb.from('posts').select(columns).eq('kind', kind)

const toSummary = (row: QueryData<ReturnType<typeof summaries>>[number]): PostSummary => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  summary: row.summary,
  theme: row.theme,
  level: row.level,
  readingMinutes: row.reading_minutes,
  author: row.author_name,
  isByCommunity: row.by_community,
  publishedAt: row.published_at ?? '',
  changedAt: laterOf(row.words_changed_at, row.published_at ?? row.words_changed_at),
  cover: coverPicture(row.cover, row.cover_key),
})

/** The database hides a post until its time comes, and nobody saves anything at that moment. */
export async function publishedPosts(kind: PostKind): Promise<PostSummary[]> {
  'use cache'
  cacheLife(life.clock)
  cacheTag(tags.posts(kind), tags.media())
  const rows = must(await summaries(kind).order('published_at', { ascending: false }).limit(200))
  return rows.map(toSummary)
}

export async function postBySlug(kind: PostKind, slug: string): Promise<Post | null> {
  'use cache'
  if (!isSlug(slug)) return null
  cacheLife(life.clock)
  cacheTag(tags.post(kind, slug), tags.media())
  const row = must(
    await publicDb
      .from('posts')
      .select(`${columns}, blocks`)
      .eq('kind', kind)
      .eq('slug', slug)
      .maybeSingle(),
  )
  return row && { ...toSummary(row), blocks: await showBlocks(row.blocks) }
}
