import 'server-only'
import { missingFile } from '@/features/site/missing-file'
import type { ShownBlock } from '@/lib/blocks-shown'
import { siteLink } from '@/lib/links'
import { toMarkdown } from '@/lib/markdown'
import { siteUrl } from '@/lib/public-env'
import { formatDay } from '@/lib/time'
import type { Post, PostKind } from './post'
import { postBySlug } from './queries'

const pagePath = (kind: PostKind, slug: string) =>
  kind === 'article' ? (`/blog/${slug}` as const) : (`/guides/${slug}` as const)
export const markdownPath = (kind: PostKind, slug: string) =>
  `${pagePath(kind, slug)}/text.md` as const

/** Whoever reads the file is not on our site, so every address in it is a full one. */
const full = (address: string) => new URL(address, siteUrl).href
const withFullLinks = (text: Extract<ShownBlock, { type: 'text' }>['text']) =>
  text.map((span) => (span.link ? { ...span, link: full(span.link) } : span))

function forOutside(block: ShownBlock): Exclude<ShownBlock, { type: 'image' }> {
  switch (block.type) {
    case 'image': {
      const words = block.caption || block.picture.alt || 'Open it'
      const link = full(block.picture.src)
      return { type: 'text', text: [{ text: 'Picture: ' }, { text: words, link }] }
    }
    case 'text':
      return { ...block, text: withFullLinks(block.text) }
    case 'list':
      return { ...block, items: block.items.map(withFullLinks) }
    default:
      return block
  }
}

/** The article, and under it who wrote it, when, and where it stands. */
export function asMarkdown(kind: PostKind, post: Post) {
  const { title, summary, theme, level, author, publishedAt, changedAt } = post
  const address = siteLink(pagePath(kind, post.slug))
  const days = [...new Set([formatDay(publishedAt), formatDay(changedAt)])].join(', changed ')
  const source = [
    { text: `${author || 'KEC IT Club'}, ${days}. ` },
    { text: address, link: address },
  ]
  return toMarkdown({
    ...{ title, summary, theme, level },
    blocks: [...post.blocks.map(forOutside), { type: 'text', text: source }],
  })
}

/** The same read as the page, so it is never earlier online than the page and leaves with it. */
export async function markdownAnswer(kind: PostKind, slug: string) {
  const post = await postBySlug(kind, slug)
  if (!post) return missingFile(pagePath(kind, slug), 'text.md')
  return new Response(asMarkdown(kind, post), {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      Link: `<${siteLink(pagePath(kind, slug))}>; rel="canonical"`,
    },
  })
}
