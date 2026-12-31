import { notFound } from 'next/navigation'
import { Alert } from '@/components/alert'
import { Blocks } from '@/components/blocks'
import { Box } from '@/components/dashboard/box'
import { PageHead } from '@/components/dashboard/page-head'
import type { Staff } from '@/lib/auth/staff'
import { readBlocks } from '@/lib/blocks'
import type { ShownBlock } from '@/lib/blocks-shown'
import { rightNow } from '@/lib/made-at'
import { formatAgo } from '@/lib/time'
import type { PostKind } from './post'
import { PostEditor } from './post-editor'
import { PostMenu } from './post-menu'
import { notesOf } from './review-queries'
import { picturesOf, postToEdit, type EditedPost } from './staff-queries'
import { StateBadge } from './state-badge'

/** The editor, or only the text when it is on the site already and belongs to the admins now. */
export async function EditPost({ kind, staff, id }: { kind: PostKind; staff: Staff; id: string }) {
  const [post, now] = await Promise.all([
    /^\d{1,15}$/.test(id) ? postToEdit(staff, kind, Number(id)) : null,
    rightNow(),
  ])
  if (!post) notFound()
  const mayPublish = staff.rights.includes('publish')
  const isLive = post.state === 'published' && Date.parse(post.publishedAt ?? '') <= now
  if (!mayPublish && post.state === 'published') return <ReadPost post={post} isLive={isLive} />
  const [pictures, review] = await Promise.all([
    picturesOf(post.words),
    post.state === 'published' ? null : notesOf(staff, post),
  ])
  const ago = formatAgo(post.updatedAt, now)
  return (
    <PostEditor
      kind={kind}
      post={post}
      pictures={pictures}
      review={review && { ...review, isAuthor: post.author === staff.userId }}
      mayPublish={mayPublish}
      isLive={isLive}
      me={staff.userId}
      savedAgo={ago.charAt(0).toLowerCase() + ago.slice(1)}
    />
  )
}

async function ReadPost({ post, isLive }: { post: EditedPost; isLive: boolean }) {
  const { id, kind, state, words } = post
  const { slug, title, summary } = words
  const known = new Map((await picturesOf(words)).map((picture) => [picture.id, picture]))
  const blocks = readBlocks(JSON.parse(words.blocks)).flatMap((block): ShownBlock[] => {
    if (block.type !== 'image') return [block]
    const picture = known.get(block.mediaId)
    return picture ? [{ ...block, picture }] : []
  })
  return (
    <>
      <PageHead title={title} text={summary}>
        <StateBadge state={state} />
        <PostMenu kind={kind} mayPublish={false} post={{ id, slug, title, state, isLive }} />
      </PageHead>
      <Alert title="It is published">
        Ask a lead writer or an admin when something in it has to change.
      </Alert>
      <Box title="Text">
        <div className="max-w-190">
          <Blocks blocks={blocks} steps={kind === 'guide'} />
        </div>
      </Box>
    </>
  )
}
