import type { Metadata } from 'next'
import { staffPage } from '@/components/dashboard/staff-page'
import { NoticeEditor } from '@/features/site/notice-editor'
import { rightNow } from '@/lib/made-at'
import { toNepalInput } from '@/lib/time'

export const metadata: Metadata = { title: 'New notice' }
export const instant = false

export default staffPage({ right: 'pages' }, async () => (
  <NoticeEditor
    notice={null}
    status="draft"
    now={toNepalInput(new Date(await rightNow()).toISOString())}
  />
))
