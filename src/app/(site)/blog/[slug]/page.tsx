import { JsonLd, postData, trailData } from '@/app/json-ld'
import { pageMetadata } from '@/app/metadata'
import { YakPortrait } from '@/components/art/yak-portrait'
import { Badge } from '@/components/badge'
import { Blocks } from '@/components/blocks'
import { CardPicture } from '@/components/cards/card'
import { FirstFlags, firstFlagsSlug } from '@/features/posts/first-flags'
import { withExplanations } from '@/features/posts/glossary'
import { markdownPath } from '@/features/posts/as-markdown'
import { postDescription, themeName } from '@/features/posts/post'
import { PostAuthor, PostDates } from '@/features/posts/post-author'
import { postBySlug, publishedPosts } from '@/features/posts/queries'
import { ReadNext } from '@/features/posts/read-next'
import { ShareRow } from '@/features/posts/share-row'
import { MovedOrNotFound } from '@/features/site/moved'
import { siteUrl } from '@/lib/public-env'

type Props = PageProps<'/blog/[slug]'>

export const ensureStatic = 'navigation'
export const instant = false

export async function generateStaticParams() {
  const posts = await publishedPosts('article')
  return posts.length ? posts.map(({ slug }) => ({ slug })) : [{ slug: 'none' }]
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  const article = await postBySlug('article', slug)
  if (!article) return { title: 'Page not found' }
  return pageMetadata({
    title: article.title,
    description: postDescription(article, 'article'),
    path: `/blog/${slug}`,
    picture: article.cover,
    post: article,
    markdown: markdownPath('article', slug),
  })
}

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params
  const article = await postBySlug('article', slug)
  if (!article) return <MovedOrNotFound path={`/blog/${slug}`} />
  return (
    <>
      <JsonLd data={[postData('article', article), trailData('blog', article)]} />
      <article>
        <header className="page-width grid grid-cols-1 gap-8 pt-(--kec-layout-section) desktop:grid-cols-2 desktop:items-center desktop:gap-16">
          <div className="grid grid-cols-1 gap-4 wrap-anywhere">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent">{themeName(article.theme)}</Badge>
              <p className="type-label-md text-muted">{article.readingMinutes} min read</p>
            </div>
            <h1 className="type-display-xl desktop:type-display-lg">{article.title}</h1>
            <p className="type-body-lg text-muted">{article.summary}</p>
          </div>
          <CardPicture picture={article.cover} eager sizes="(width >= 75rem) 38rem, 100vw" />
        </header>
        <div className="page-width flex flex-col gap-10 pt-10 pb-(--kec-layout-section) desktop:flex-row desktop:gap-20 desktop:pt-14">
          <div className="flex flex-wrap items-center justify-between gap-6 desktop:sticky desktop:top-10 desktop:w-70 desktop:shrink-0 desktop:flex-col desktop:items-start desktop:self-start">
            <div className="flex items-center gap-3">
              <YakPortrait tone="pale" className="w-12" />
              <div className="min-w-0">
                <PostAuthor post={article} />
                <PostDates post={article} />
              </div>
            </div>
            <ShareRow address={`${siteUrl}/blog/${slug}`} />
          </div>
          <div className="w-full min-w-0">
            <Blocks blocks={withExplanations(article.blocks)} />
            {slug === firstFlagsSlug && <FirstFlags />}
          </div>
        </div>
      </article>
      <ReadNext section="blog" posts={await publishedPosts('article')} current={article} />
    </>
  )
}
