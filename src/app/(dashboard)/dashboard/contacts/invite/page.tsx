import type { Metadata } from 'next'
import { ButtonLink } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { EmptyBox } from '@/components/dashboard/empty-box'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { InviteForm } from '@/features/contacts/invite-form'
import { alreadyInvited, contactCounts, eventsToInvite, letters } from '@/features/contacts/queries'
import { contactSteps } from '@/features/tour/steps/contacts'
import { rightNow } from '@/lib/made-at'
import { formatAgo } from '@/lib/time'

export const metadata: Metadata = { title: 'Invite people' }
export const instant = false

export default staffPage<object>({ right: 'contacts' }, async () => {
  const [counts, events, sent, now] = await Promise.all([
    contactCounts(),
    eventsToInvite(),
    letters(),
    rightNow(),
  ])
  const invited = await alreadyInvited(events.map(({ id }) => id))
  return (
    <>
      <PageHead
        title="Invite people"
        text="One email about one event, to people on the list."
        tour={contactSteps.invite}
      >
        <ButtonLink href="/dashboard/contacts" variant="secondary" size="md">
          All contacts
        </ButtonLink>
      </PageHead>
      {events.length === 0 ? (
        <EmptyBox
          title="No event to invite to"
          text="Publish an event that starts later. Then you can write to people about it."
        />
      ) : counts.all.canGet === 0 ? (
        <EmptyBox title="Nobody to invite yet" text="First somebody has to be on the list." />
      ) : (
        <InviteForm events={events} counts={counts} invited={invited} />
      )}
      {sent.length > 0 && (
        <Box title="Sent before">
          <ul className="grid grid-cols-1 gap-4">
            {sent.map((letter) => (
              <li key={letter.id} className="wrap-anywhere">
                <p>{letter.subject}</p>
                <p className="type-body-sm text-muted">
                  {letter.event}, {formatAgo(letter.created_at, now)}.{' '}
                  {letter.sent < letter.people
                    ? `${letter.sent} of ${letter.people} sent`
                    : `Sent to ${letter.people}`}
                </p>
              </li>
            ))}
          </ul>
        </Box>
      )}
    </>
  )
})
