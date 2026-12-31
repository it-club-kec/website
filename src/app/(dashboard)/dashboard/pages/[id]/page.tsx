import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { staffPage } from '@/components/dashboard/staff-page'
import { PageEditor } from '@/features/site/page-editor'
import { pagePictures, pageToEdit } from '@/features/site/page-staff'
import { sessionDb } from '@/lib/db/session'
import { rightNow } from '@/lib/made-at'
import { rowId } from '@/lib/row-id'
import { formatAgoInside } from '@/lib/time'

export const metadata: Metadata = { title: 'Edit page' }
export const instant = false

export default staffPage<PageProps<'/dashboard/pages/[id]'>>(
  { right: 'pages' },
  async ({ params }) => {
    const id = rowId((await params).id)
    const [page, now] = await Promise.all([
      id ? pageToEdit(await sessionDb(), id) : null,
      rightNow(),
    ])
    if (!page) notFound()
    return (
      <PageEditor
        page={page}
        pictures={await pagePictures(page.words)}
        savedAgo={formatAgoInside(page.updatedAt, now)}
      />
    )
  },
)
