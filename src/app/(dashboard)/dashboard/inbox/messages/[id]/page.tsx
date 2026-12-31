import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { staffPage } from '@/components/dashboard/staff-page'
import { MessagesScreen } from '@/features/messages/messages-screen'
import { rowId } from '@/lib/row-id'

export const metadata: Metadata = { title: 'Messages' }
export const instant = false

export default staffPage<PageProps<'/dashboard/inbox/messages/[id]'>>(
  { right: 'inbox' },
  async ({ params }) => {
    const id = rowId((await params).id)
    if (!id) notFound()
    return <MessagesScreen id={id} />
  },
)
