import type { Metadata } from 'next'
import { staffPage } from '@/components/dashboard/staff-page'
import { EditPost } from '@/features/posts/edit-post'
import { writers } from '@/features/posts/staff-queries'

export const metadata: Metadata = { title: 'Edit guide' }
export const instant = false

export default staffPage<PageProps<'/dashboard/guides/[id]'>>(
  writers,
  async ({ staff, params }) => <EditPost kind="guide" staff={staff} id={(await params).id} />,
)
