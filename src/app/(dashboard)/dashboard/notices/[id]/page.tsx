import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { staffPage } from '@/components/dashboard/staff-page'
import { NoticeEditor } from '@/features/site/notice-editor'
import { noticeToEdit } from '@/features/site/notice-staff'
import { noticeStatus } from '@/features/site/notice-words'
import { sessionDb } from '@/lib/db/session'
import { rightNow } from '@/lib/made-at'
import { rowId } from '@/lib/row-id'

export const metadata: Metadata = { title: 'Edit notice' }
export const instant = false

export default staffPage<PageProps<'/dashboard/notices/[id]'>>(
  { right: 'pages' },
  async ({ params }) => {
    const id = rowId((await params).id)
    const [notice, now] = await Promise.all([
      id ? noticeToEdit(await sessionDb(), id) : null,
      rightNow(),
    ])
    if (!notice) notFound()
    return <NoticeEditor notice={notice} status={noticeStatus(notice, now)} now="" />
  },
)
