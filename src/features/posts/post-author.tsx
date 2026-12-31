import { formatDay } from '@/lib/time'
import type { PostSummary } from './post'

/** The name under an article. A name that is hidden says nothing about the person either. */
export const PostAuthor = ({ post }: { post: Pick<PostSummary, 'author' | 'isByCommunity'> }) =>
  post.author && (
    <p className="type-label-lg wrap-anywhere">
      {post.author}
      {post.isByCommunity && (
        <span className="inline-block type-body-sm text-muted">
          <span className="sr-only">,</span> Community writer
        </span>
      )}
    </p>
  )

/** The day of the last change stands there only when it is another day. */
export function PostDates({ post }: { post: Pick<PostSummary, 'publishedAt' | 'changedAt'> }) {
  const [published, changed] = [formatDay(post.publishedAt), formatDay(post.changedAt)]
  return (
    <p className="type-body-sm text-muted">
      <time dateTime={post.publishedAt}>{published}</time>
      {changed !== published && (
        <>
          , changed <time dateTime={post.changedAt}>{changed}</time>
        </>
      )}
    </p>
  )
}
