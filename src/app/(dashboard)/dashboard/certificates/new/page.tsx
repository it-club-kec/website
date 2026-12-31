import type { Metadata } from 'next'
import { staffPage } from '@/components/dashboard/staff-page'
import { DesignForm } from '@/features/certificates/design-form'
import { StepHead } from '@/features/certificates/step-head'

export const metadata: Metadata = { title: 'New certificates' }
export const instant = false

export default staffPage<PageProps<'/dashboard/certificates/new'>>(
  { right: 'certificates' },
  async ({ searchParams }) => {
    const { event } = await searchParams
    return (
      <>
        <StepHead step={1} text="Pick the design first. You can change it later." />
        <DesignForm chosen="took-part" event={Number(event) || null} />
      </>
    )
  },
)
