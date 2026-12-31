import { markdownAnswer } from '@/features/posts/as-markdown'
import { publishedPosts } from '@/features/posts/queries'

export async function generateStaticParams() {
  const posts = await publishedPosts('article')
  return posts.length ? posts.map(({ slug }) => ({ slug })) : [{ slug: 'none' }]
}

export const GET = async (_: Request, { params }: RouteContext<'/blog/[slug]/text.md'>) =>
  markdownAnswer('article', (await params).slug)
