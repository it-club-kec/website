import type { Metadata } from 'next'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { ImportList } from '@/features/contacts/import-list-form'
import { contactSteps } from '@/features/tour/steps/contacts'

export const metadata: Metadata = { title: 'Import a list' }
export const instant = false

export default staffPage<object>({ right: 'contacts' }, async () => (
  <>
    <PageHead
      title="Import a list"
      text="Bring in people from an earlier hackathon or event."
      tour={contactSteps.import}
    />
    <ImportList />
  </>
))
