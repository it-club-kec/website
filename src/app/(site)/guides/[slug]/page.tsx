import { JsonLd, postData, trailData } from '@/app/json-ld'
import { pageMetadata } from '@/app/metadata'
import { Blocks, headingsOf } from '@/components/blocks'
import { pages } from '@/components/layout/nav'
import { PageTop } from '@/components/layout/page-top'
import { Contents } from '@/features/posts/contents'
import { withExplanations } from '@/features/posts/glossary'
import { markdownPath } from '@/features/posts/as-markdown'
import { postDescription } from '@/features/posts/post'
import { PostAuthor, PostDates } from '@/features/posts/post-author'
import { postBySlug, publishedPosts } from '@/features/posts/queries'
import { ReadNext } from '@/features/posts/read-next'
import { MovedOrNotFound } from '@/features/site/moved'

type Props = PageProps<'/guides/[slug]'>

export const ensureStatic = 'navigation'
export const instant = false

export async function generateStaticParams() {
  const posts = await publishedPosts('guide')
  return posts.length ? posts.map(({ slug }) => ({ slug })) : [{ slug: 'none' }]
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  const guide = await postBySlug('guide', slug)
  if (!guide) return { title: 'Page not found' }
  return pageMetadata({
    title: guide.title,
    description: postDescription(guide, 'guide'),
    path: `/guides/${slug}`,
    picture: guide.cover,
    post: guide,
    markdown: markdownPath('guide', slug),
  })
}

export default async function GuidePage({ params }: Props) {
  const { slug } = await params
  const guide = await postBySlug('guide', slug)
  if (!guide) return <MovedOrNotFound path={`/guides/${slug}`} />
  const headings = headingsOf(guide.blocks)
  return (
    <>
      <JsonLd data={[postData('guide', guide), trailData('guides', guide)]} />
      <PageTop
        tone="dark"
        mark
        tight
        trail={[pages.home, pages.guides]}
        title={guide.title}
        intro={guide.summary}
      >
        <div>
          <PostAuthor post={guide} />
          <PostDates post={guide} />
        </div>
      </PageTop>
      <div className="page-width flex flex-col gap-10 pt-8 pb-(--kec-layout-section) desktop:flex-row desktop:gap-20 desktop:pt-10">
        {headings.length > 1 && <Contents headings={headings} />}
        <article aria-label={guide.title} className="w-full min-w-0 [&>div>:is(p,ul,ol)]:max-w-230">
          <Blocks blocks={withExplanations(guide.blocks)} steps />
        </article>
      </div>
      <ReadNext section="guides" posts={await publishedPosts('guide')} current={guide} />
    </>
  )
}
