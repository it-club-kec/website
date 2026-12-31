import { YakPortrait } from '@/components/art/yak-portrait'
import { Avatar } from '@/components/avatar'
import { Badge } from '@/components/badge'
import { cx } from '@/lib/cx'
import { PostAuthor } from '@/features/posts/post-author'
import { formatDay } from '@/lib/time'
import {
  CardArrow,
  cardFrame,
  CardLink,
  CardPicture,
  cardSpace,
  type Heading,
  HoverLine,
} from './card'
import { levelName, type PostSummary, themeName } from '@/features/posts/post'

type Props = { post: PostSummary; heading?: Heading; eager?: boolean }

export function GuideCard({ post, heading: Title = 'h3', eager }: Props) {
  return (
    <article className={cx(cardFrame, 'flex-col')}>
      <CardPicture picture={post.cover} eager={eager} className="aspect-[411/245]" />
      <div className={cx('flex grow flex-col items-start gap-6', cardSpace)}>
        <Badge>{levelName(post.level)}</Badge>
        <div className="grid w-full grid-cols-1 gap-2">
          <Title className="type-heading-md">
            <CardLink href={`/guides/${post.slug}`}>{post.title}</CardLink>
          </Title>
          <p className="type-body-md text-muted">{post.summary}</p>
        </div>
        <div className="mt-auto flex w-full items-center justify-between gap-4">
          <p className="min-w-0 type-label-md text-muted">{post.readingMinutes} min read</p>
          <CardArrow />
        </div>
      </div>
      <HoverLine />
    </article>
  )
}

/** For phones, under one big card. */
export function GuideRow({ post, heading: Title = 'h3', eager }: Props) {
  return (
    <article className={cx(cardFrame, 'items-center gap-4 pr-4')}>
      <CardPicture
        picture={post.cover}
        eager={eager}
        sizes="142px"
        className="aspect-video w-35.5 max-w-[43%] shrink-0 self-stretch"
      />
      <div className="grid min-w-0 flex-1 grid-cols-1 gap-1 py-2">
        <Title className="type-label-lg">
          <CardLink href={`/guides/${post.slug}`}>{post.title}</CardLink>
        </Title>
        <p className="type-body-sm text-muted">{post.readingMinutes} min read</p>
      </div>
      <HoverLine />
    </article>
  )
}

export function BlogCard({ post, heading: Title = 'h3', eager }: Props) {
  return (
    <article className={cx(cardFrame, 'flex-col')}>
      <CardPicture picture={post.cover} eager={eager} className="aspect-[411/216]" />
      <div className={cx('flex grow flex-col gap-4', cardSpace)}>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{themeName(post.theme)}</Badge>
          <p className="min-w-0 type-label-md text-muted">{post.readingMinutes} min read</p>
        </div>
        <Title className="type-heading-md">
          <CardLink href={`/blog/${post.slug}`}>{post.title}</CardLink>
        </Title>
        <p className="type-body-md text-muted">{post.summary}</p>
        <div className="mt-auto flex flex-wrap items-center gap-3">
          <Avatar art={<YakPortrait tone="pale" />} />
          <div className="min-w-[min(6rem,100%)] flex-1">
            <PostAuthor post={post} />
            <p className="type-body-sm text-muted">
              <time dateTime={post.publishedAt}>{formatDay(post.publishedAt)}</time>
            </p>
          </div>
          <CardArrow />
        </div>
      </div>
      <HoverLine />
    </article>
  )
}
