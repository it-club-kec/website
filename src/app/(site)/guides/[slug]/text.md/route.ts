import { markdownAnswer } from '@/features/posts/as-markdown'
import { publishedPosts } from '@/features/posts/queries'

export async function generateStaticParams() {
  const posts = await publishedPosts('guide')
  return posts.length ? posts.map(({ slug }) => ({ slug })) : [{ slug: 'none' }]
}

export const GET = async (_: Request, { params }: RouteContext<'/guides/[slug]/text.md'>) =>
  markdownAnswer('guide', (await params).slug)
