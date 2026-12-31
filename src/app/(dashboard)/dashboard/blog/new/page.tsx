import type { Metadata } from 'next'
import { staffPage } from '@/components/dashboard/staff-page'
import { PostEditor } from '@/features/posts/post-editor'
import { writers } from '@/features/posts/staff-queries'

export const metadata: Metadata = { title: 'New article' }
export const instant = false

export default staffPage(writers, async ({ staff }) => (
  <PostEditor
    kind="article"
    post={null}
    mayPublish={staff.rights.includes('publish')}
    isLive={false}
    savedAgo=""
    me={staff.userId}
  />
))
