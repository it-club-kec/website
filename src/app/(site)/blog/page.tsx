import { pageMetadata } from '@/app/metadata'
import { publicPages } from '@/app/public-pages'
import { ArticleList, articleLists } from '@/features/posts/article-list'
import { publishedPosts } from '@/features/posts/queries'

export const metadata = pageMetadata(publicPages.blog)

export default async function BlogPage() {
  const posts = await publishedPosts('article')
  return <ArticleList posts={posts} list={articleLists(posts)[0]!} />
}
