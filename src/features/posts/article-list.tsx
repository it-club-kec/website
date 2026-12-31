import { Badge } from '@/components/badge'
import { Yak } from '@/components/art/yak'
import { CardArrow, cardFrame, CardLink, CardPicture, HoverLine } from '@/components/cards/card'
import { EmptySection } from '@/components/cards/empty-section'
import { BlogCard } from '@/components/cards/post-cards'
import { PageTop } from '@/components/layout/page-top'
import { SectionHeading } from '@/components/layout/section-heading'
import { Pagination } from '@/components/pagination'
import { cx } from '@/lib/cx'
import { listAddress, postLists, type PostList } from './lists'
import { themeName, type PostSummary } from './post'
import { few, TopicLinks } from './topic-links'
import { WriteBand } from './write-band'

export const articleLists = (posts: PostSummary[]) => postLists(posts, { size: 6, onTop: 1 })

export function ArticleList({ posts, list }: { posts: PostSummary[]; list: PostList }) {
  const newest = posts[0]
  const onTop = list.topic === 'all' && list.page === 1
  return (
    <>
      <PageTop title="Blog" intro="Stories and ideas from the club and its friends.">
        {posts.length > few && <TopicLinks section="blog" posts={posts} selected={list.topic} />}
      </PageTop>
      {newest && onTop && (
        <div className={cx('page-width', list.posts.length === 0 && 'pb-(--kec-layout-section)')}>
          <LargeArticle post={newest} />
        </div>
      )}
      {!newest && (
        <div className="page-width pb-(--kec-layout-section)">
          <EmptySection kind="blog" href="/sign-up" />
        </div>
      )}
      {list.posts.length > 0 && (
        <section
          className={cx(
            'page-width grid grid-cols-1 gap-8 tablet:gap-10',
            onTop ? 'section-space' : 'pb-(--kec-layout-section)',
          )}
        >
          <SectionHeading title={list.topic === 'all' ? 'Latest' : themeName(list.topic)} />
          <ul className="grid gap-4 tablet:grid-cols-2 tablet:gap-6 desktop:grid-cols-3">
            {list.posts.map((post) => (
              <li key={post.slug} className="grid">
                <BlogCard post={post} />
              </li>
            ))}
          </ul>
          <Pagination
            page={list.page}
            pages={list.pages}
            href={(page) => listAddress('blog', list.topic, page)}
          />
        </section>
      )}
      {newest && (
        <WriteBand
          color="bg-accent"
          title="Have something to say?"
          text="Write an article with us. Ask for a writer account. We check every article before it goes online."
          button="Write for us"
        >
          <Yak pose="read" className="w-45 max-w-full shrink-0 desktop:w-65" />
        </WriteBand>
      )}
    </>
  )
}

/** The newest article, inside the page like every other card, so its picture is never cut by the window. */
function LargeArticle({ post }: { post: PostSummary }) {
  return (
    <article className={cx(cardFrame, 'flex-col overflow-hidden desktop:flex-row')}>
      <CardPicture
        picture={post.cover}
        eager
        sizes="(width >= 75rem) 640px, 100vw"
        className="aspect-video desktop:w-[55%] desktop:shrink-0"
      />
      <div className="flex min-w-0 grow flex-col items-start justify-center gap-4 p-[min(1.5rem,6vw)] wrap-anywhere tablet:p-10">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="accent">{themeName(post.theme)}</Badge>
          <p className="type-label-md text-muted">{post.readingMinutes} min read</p>
        </div>
        <h2 className="type-heading-xl desktop:type-heading-lg">
          <CardLink href={`/blog/${post.slug}`}>{post.title}</CardLink>
        </h2>
        <p className="type-body-lg text-muted">{post.summary}</p>
        {/* The whole card is the link already, so this only looks like a button. */}
        <span
          aria-hidden="true"
          className="mt-2 inline-flex min-h-12 items-center gap-2 bg-primary px-6 type-label-lg text-on-primary transition-colors duration-hover group-hover:bg-primary-hover"
        >
          Read the article
          <CardArrow />
        </span>
      </div>
      <HoverLine />
    </article>
  )
}
