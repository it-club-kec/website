import { pageMetadata } from '@/app/metadata'
import { publicPages } from '@/app/public-pages'
import { GuideList, guideLists } from '@/features/posts/guide-list'
import { findList, listAddress, listParams, listTitle } from '@/features/posts/lists'
import { publishedPosts } from '@/features/posts/queries'
import { MovedOrNotFound } from '@/features/site/moved'

type Props = PageProps<'/guides/topic/[...list]'>

export const ensureStatic = 'navigation'
export const instant = false

async function find(params: Props['params']) {
  const posts = await publishedPosts('guide')
  return { posts, list: findList(guideLists(posts), 'guides', (await params).list) }
}

export async function generateStaticParams() {
  return listParams(guideLists(await publishedPosts('guide')), 'guides')
}

export async function generateMetadata({ params }: Props) {
  const { list } = await find(params)
  if (!list) return { title: 'Page not found' }
  return pageMetadata({
    title: listTitle('Guides', list),
    description: `${listTitle('Guides', list)}. ${publicPages.guides.description}`,
    path: listAddress('guides', list.topic, list.page),
  })
}

export default async function GuideTopicPage({ params }: Props) {
  const { posts, list } = await find(params)
  if (!list) return <MovedOrNotFound path={`/guides/topic/${(await params).list.join('/')}`} />
  return <GuideList posts={posts} list={list} />
}
