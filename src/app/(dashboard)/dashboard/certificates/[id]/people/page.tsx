import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { staffPage } from '@/components/dashboard/staff-page'
import { groupPage } from '@/features/certificates/addresses'
import { isDraft } from '@/features/certificates/group'
import { PeopleStep } from '@/features/certificates/people-step'
import { groupOr404, peopleOfGroup } from '@/features/certificates/queries'
import { StepHead } from '@/features/certificates/step-head'

export const metadata: Metadata = { title: 'People who get certificates' }
export const instant = false

export default staffPage<PageProps<'/dashboard/certificates/[id]/people'>>(
  { right: 'certificates' },
  async ({ params }) => {
    const group = await groupOr404(params)
    if (!isDraft(group)) redirect(groupPage(group))
    const people = await peopleOfGroup(group.id)
    return (
      <>
        <StepHead
          step={3}
          text={`For ${group.title}. Everyone here gets their own certificate and ID.`}
        />
        <PeopleStep
          key={group.id}
          group={group.id}
          hasEvent={group.eventId !== null}
          people={people.filter(({ status }) => status !== 'cancelled')}
        />
      </>
    )
  },
)
