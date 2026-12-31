import type { Metadata } from 'next'
import { staffPage } from '@/components/dashboard/staff-page'
import { ReviewList } from '@/features/posts/review-list'

export const metadata: Metadata = { title: 'To review' }
export const instant = false

export default staffPage<PageProps<'/dashboard/review'>>(
  { right: 'publish' },
  async ({ searchParams }) => <ReviewList query={await searchParams} />,
)
