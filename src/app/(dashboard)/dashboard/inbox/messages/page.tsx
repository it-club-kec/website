import type { Metadata } from 'next'
import { staffPage } from '@/components/dashboard/staff-page'
import { MessagesScreen } from '@/features/messages/messages-screen'
import { rowId } from '@/lib/row-id'

export const metadata: Metadata = { title: 'Messages' }
export const instant = false

export default staffPage<PageProps<'/dashboard/inbox/messages'>>(
  { right: 'inbox' },
  async ({ searchParams }) => <MessagesScreen before={rowId((await searchParams).before)} />,
)
