import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { staffPage } from '@/components/dashboard/staff-page'
import { groupPage } from '@/features/certificates/addresses'
import { DesignForm } from '@/features/certificates/design-form'
import { isDraft } from '@/features/certificates/group'
import { groupOr404 } from '@/features/certificates/queries'
import { StepHead } from '@/features/certificates/step-head'

export const metadata: Metadata = { title: 'Design of certificates' }
export const instant = false

export default staffPage<PageProps<'/dashboard/certificates/[id]/design'>>(
  { right: 'certificates' },
  async ({ params }) => {
    const group = await groupOr404(params)
    if (!isDraft(group)) redirect(groupPage(group))
    return (
      <>
        <StepHead step={1} text={`For ${group.title}. A change asks for a new test.`} />
        <DesignForm chosen={group.design} group={group.id} />
      </>
    )
  },
)
