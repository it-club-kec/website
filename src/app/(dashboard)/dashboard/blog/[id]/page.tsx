import type { Metadata } from 'next'
import { staffPage } from '@/components/dashboard/staff-page'
import { EditPost } from '@/features/posts/edit-post'
import { writers } from '@/features/posts/staff-queries'

export const metadata: Metadata = { title: 'Edit article' }
export const instant = false

export default staffPage<PageProps<'/dashboard/blog/[id]'>>(writers, async ({ staff, params }) => (
  <EditPost kind="article" staff={staff} id={(await params).id} />
))
