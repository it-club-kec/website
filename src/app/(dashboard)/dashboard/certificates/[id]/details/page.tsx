import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { staffPage } from '@/components/dashboard/staff-page'
import { groupPage } from '@/features/certificates/addresses'
import { DetailsForm } from '@/features/certificates/details-form'
import { isDraft } from '@/features/certificates/group'
import { certificateOf, pictureOf } from '@/features/certificates/paper'
import { eventChoices, groupOr404, signers } from '@/features/certificates/queries'
import { StepHead } from '@/features/certificates/step-head'
import { rightNow } from '@/lib/made-at'

export const metadata: Metadata = { title: 'Details of certificates' }
export const instant = false

export default staffPage<PageProps<'/dashboard/certificates/[id]/details'>>(
  { right: 'certificates' },
  async ({ params }) => {
    const group = await groupOr404(params)
    if (!isDraft(group)) redirect(groupPage(group))
    const [events, known] = await Promise.all([
      eventChoices(await rightNow(), group.eventId),
      signers(),
    ])
    const chosen = group.signatures.flatMap((id) => known.find((one) => one.id === id) ?? [])
    const { id, version, design, kind, title, label, date, length, sentence } = group
    return (
      <>
        <StepHead step={2} text={`For ${title}. A change asks for a new test.`} />
        <DetailsForm
          key={version}
          details={{
            ...{ id, version, design, kind, title, label, date, length, sentence },
            event: group.eventId ? String(group.eventId) : '',
            projectUrl: group.projectUrl ?? '',
            from: group.from ?? '',
            signatures: chosen.map((one) => String(one.id)),
          }}
          events={events}
          signers={known}
          picture={await pictureOf(certificateOf(group, chosen))}
        />
      </>
    )
  },
)
