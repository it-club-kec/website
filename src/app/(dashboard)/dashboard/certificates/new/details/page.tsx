import type { Metadata } from 'next'
import { staffPage } from '@/components/dashboard/staff-page'
import { DetailsForm } from '@/features/certificates/details-form'
import { certificateOf, pictureOf } from '@/features/certificates/paper'
import { eventChoices, signers } from '@/features/certificates/queries'
import { StepHead } from '@/features/certificates/step-head'
import { type DesignKey, designs, isDesign } from '@/lib/certificates/designs'
import { rightNow } from '@/lib/made-at'
import { nepalDay } from '@/lib/time'

export const metadata: Metadata = { title: 'New certificates' }
export const instant = false

const usualLabel: Partial<Record<DesignKey, string>> = {
  volunteer: 'Volunteers',
  formal: 'Mentors',
  speaker: 'Speakers',
  instructor: 'Instructors',
  committee: 'Committee',
  award: 'Award',
  first: 'First place',
  second: 'Second place',
  third: 'Third place',
  contributor: 'Contributors',
}

export default staffPage<PageProps<'/dashboard/certificates/new/details'>>(
  { right: 'certificates' },
  async ({ searchParams }) => {
    const { design: asked, event: wanted } = await searchParams
    const design = typeof asked === 'string' && isDesign(asked) ? asked : 'took-part'
    const now = await rightNow()
    const [events, known] = await Promise.all([
      eventChoices(now, Number(wanted) || null),
      signers(),
    ])
    const event = events.find(({ id }) => id === Number(wanted))
    const isProject = design === 'contributor' && !event
    const details = {
      design,
      kind: isProject ? ('contribution' as const) : ('event' as const),
      event: event ? String(event.id) : '',
      title: event?.title ?? '',
      projectUrl: '',
      label: isProject ? '' : (usualLabel[design] ?? 'Took part'),
      from: '',
      date: event?.date ?? '',
      length: event?.length ?? '',
      sentence: event ? designs[design].usual(event.title) : '',
      signatures: known.length <= 3 ? known.map(({ id }) => String(id)) : [],
    }
    const chosen = known.filter(({ id }) => details.signatures.includes(String(id)))
    const paper = { ...details, date: details.date || nepalDay(now), from: null }
    return (
      <>
        <StepHead step={2} text="Pick the event and the rest fills itself in." />
        <DetailsForm
          details={details}
          events={events}
          signers={known}
          picture={await pictureOf(certificateOf(paper, chosen))}
        />
      </>
    )
  },
)
