import type { Metadata } from 'next'
import { staffPage } from '@/components/dashboard/staff-page'
import { ReviewPost } from '@/features/posts/review-post'

export const metadata: Metadata = { title: 'Review' }
export const instant = false

export default staffPage<PageProps<'/dashboard/review/[id]'>>(
  { right: 'publish' },
  async ({ staff, params }) => <ReviewPost staff={staff} id={(await params).id} />,
)
