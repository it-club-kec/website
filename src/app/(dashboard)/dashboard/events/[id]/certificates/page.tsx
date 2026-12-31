import type { Metadata } from 'next'
import { ButtonLink } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { EmptyBox } from '@/components/dashboard/empty-box'
import { staffPage } from '@/components/dashboard/staff-page'
import { newGroup } from '@/features/certificates/addresses'
import { GroupList, GroupRow } from '@/features/certificates/group-row'
import { groupsOf } from '@/features/certificates/queries'
import { EventHead, eventLine } from '@/features/events/event-head'
import { eventOr404 } from '@/features/events/staff'

export const metadata: Metadata = { title: 'Certificates of an event' }
export const instant = false

export default staffPage<PageProps<'/dashboard/events/[id]/certificates'>>(
  { right: 'certificates' },
  async ({ params }) => {
    const event = await eventOr404(params)
    const { id, title } = event
    const groups = await groupsOf({ event: id })
    return (
      <>
        <EventHead id={id} title={title} text={eventLine(event)} current="certificates" />
        {groups.length > 0 ? (
          <>
            <h2 className="sr-only">Groups of certificates</h2>
            <GroupList label={`Certificates of ${title}`}>
              {groups.map((group) => (
                <GroupRow key={group.id} group={group} inEvent />
              ))}
            </GroupList>
            <Box title="One more group for this event">
              <div className="flex flex-wrap items-center gap-4">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="type-label-lg">Winners, volunteers or speakers</p>
                  <p className="type-body-sm text-muted">
                    Each group has its own design and sentence.
                  </p>
                </div>
                <ButtonLink href={newGroup(id)} size="md">
                  New group
                </ButtonLink>
              </div>
            </Box>
          </>
        ) : (
          <EmptyBox
            title="No certificates yet"
            text="Pick a design, add the names, and everybody gets their own."
          >
            <ButtonLink href={newGroup(id)}>Make certificates</ButtonLink>
          </EmptyBox>
        )}
      </>
    )
  },
)
