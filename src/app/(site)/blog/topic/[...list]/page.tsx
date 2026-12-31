import { pageMetadata } from '@/app/metadata'
import { publicPages } from '@/app/public-pages'
import { ArticleList, articleLists } from '@/features/posts/article-list'
import { findList, listAddress, listParams, listTitle } from '@/features/posts/lists'
import { publishedPosts } from '@/features/posts/queries'
import { MovedOrNotFound } from '@/features/site/moved'

type Props = PageProps<'/blog/topic/[...list]'>

export const ensureStatic = 'navigation'
export const instant = false

async function find(params: Props['params']) {
  const posts = await publishedPosts('article')
  return { posts, list: findList(articleLists(posts), 'blog', (await params).list) }
}

export async function generateStaticParams() {
  return listParams(articleLists(await publishedPosts('article')), 'blog')
}

export async function generateMetadata({ params }: Props) {
  const { list } = await find(params)
  if (!list) return { title: 'Page not found' }
  return pageMetadata({
    title: listTitle('Blog', list),
    description: `${listTitle('Blog', list)}. ${publicPages.blog.description}`,
    path: listAddress('blog', list.topic, list.page),
  })
}

export default async function BlogTopicPage({ params }: Props) {
  const { posts, list } = await find(params)
  if (!list) return <MovedOrNotFound path={`/blog/topic/${(await params).list.join('/')}`} />
  return <ArticleList posts={posts} list={list} />
}
