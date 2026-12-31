import { notFound } from 'next/navigation'
import type { Staff } from '@/lib/auth/staff'
import { readBlocks } from '@/lib/blocks'
import type { ShownBlock } from '@/lib/blocks-shown'
import { drawnCover } from '@/lib/picture'
import { rightNow } from '@/lib/made-at'
import { kindWords } from './draft'
import { levelName, themeName } from './post'
import { byline, sentWords } from './review-list'
import { isFromCommunity, notesOf } from './review-queries'
import { ReviewReader } from './review-reader'
import { picturesOf, postToReview } from './staff-queries'

/** An article or a guide as visitors will see it, with a place for notes under every block. */
export async function ReviewPost({ staff, id }: { staff: Staff; id: string }) {
  const post = /^\d{1,15}$/.test(id) ? await postToReview(staff, Number(id)) : null
  if (!post) notFound()
  const { words, state } = post
  const [pictures, isCommunity, { notes, asked }, now] = await Promise.all([
    picturesOf(words),
    isFromCommunity(post.author),
    notesOf(staff, post),
    rightNow(),
  ])
  const known = new Map(pictures.map((picture) => [picture.id, picture]))
  const blocks = readBlocks(JSON.parse(words.blocks))
  const shown = blocks.flatMap((block): ShownBlock[] => {
    if (block.type !== 'image') return [block]
    const picture = known.get(block.mediaId)
    return picture ? [{ ...block, picture }] : []
  })
  const cover = known.get(Number(words.coverId))
  const by = byline(post.authorName, isCommunity)
  return (
    <ReviewReader
      key={post.id}
      post={{
        id: post.id,
        kind: post.kind,
        version: post.version,
        state,
        isSecond: asked !== null,
        text: state === 'in_review' ? `${by}. ${sentWords(post.sentAt, asked !== null, now)}.` : by,
        address: `${kindWords[post.kind].path}/${words.slug}`,
        theme: themeName(words.theme),
        level: post.kind === 'guide' ? levelName(words.level) : null,
        cover: cover ?? drawnCover(words.coverKey),
        pictures: Object.fromEntries(pictures.map(({ id, alt }) => [id, alt])),
        isLive: state === 'published' && Date.parse(post.publishedAt ?? '') <= now,
        title: words.title,
        summary: words.summary,
        blocks: shown,
        checks: {
          words: Boolean(words.title && words.summary && blocks.length > 0),
          cover: words.coverId === '' || known.has(Number(words.coverId)),
          pictures: shown.length === blocks.length && pictures.every(({ alt }) => alt.trim()),
        },
      }}
      notes={notes}
      asked={asked && { by: asked.reviewer_name, words: asked.words, at: asked.created_at }}
    />
  )
}
