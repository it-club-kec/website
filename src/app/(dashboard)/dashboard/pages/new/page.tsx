import type { Metadata } from 'next'
import { staffPage } from '@/components/dashboard/staff-page'
import { PageEditor } from '@/features/site/page-editor'
import { privacyText } from '@/features/site/privacy-text'

export const metadata: Metadata = { title: 'New page' }
export const instant = false

export default staffPage<PageProps<'/dashboard/pages/new'>>(
  { right: 'pages' },
  async ({ searchParams }) => {
    const isPrivacy = (await searchParams).for === 'privacy'
    return (
      <PageEditor
        page={null}
        start={
          isPrivacy
            ? { title: 'Privacy', slug: 'privacy', blocks: JSON.stringify(privacyText) }
            : undefined
        }
        savedAgo=""
      />
    )
  },
)
