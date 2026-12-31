import { pageMetadata } from '@/app/metadata'
import { publicPages } from '@/app/public-pages'
import { GuideList, guideLists } from '@/features/posts/guide-list'
import { publishedPosts } from '@/features/posts/queries'

export const metadata = pageMetadata(publicPages.guides)

export default async function GuidesPage() {
  const posts = await publishedPosts('guide')
  return <GuideList posts={posts} list={guideLists(posts)[0]!} />
}
