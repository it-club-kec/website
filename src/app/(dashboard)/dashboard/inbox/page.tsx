import type { Metadata, Route } from 'next'
import { ButtonLink } from '@/components/button'
import { EmptyBox } from '@/components/dashboard/empty-box'
import { FocusKeeper } from '@/components/dashboard/focus-keeper'
import { PageHead } from '@/components/dashboard/page-head'
import { PrivateSearch } from '@/components/dashboard/private-search'
import { staffPage } from '@/components/dashboard/staff-page'
import { InboxTabs } from '@/features/inbox/inbox-tabs'
import { AnsweredList, usualWords } from '@/features/joining/answered-list'
import { findInRequests } from '@/features/joining/find'
import { RequestList } from '@/features/joining/request-list'
import { answeredRequests, newRequests } from '@/features/joining/staff'
import { rowId } from '@/lib/row-id'
import { mostFound } from '@/lib/search-schema'

export const metadata: Metadata = { title: 'Inbox' }
export const instant = false

export default staffPage<PageProps<'/dashboard/inbox'>>(
  { right: 'inbox' },
  async ({ searchParams }) => {
    const start = rowId((await searchParams).before)
    const [requests, answered] = await Promise.all([
      start ? [] : newRequests(),
      answeredRequests(start),
    ])
    return (
      <>
        <PageHead title="Inbox" text="Everything people send to the club, in one place." />
        <InboxTabs current="requests" />
        <PrivateSearch label="Name, email or words" most={mostFound} find={findInRequests}>
          {!start && (
            <FocusKeeper label="Requests to join" className="grid grid-cols-1 gap-6">
              {requests.length === 0 ? (
                <EmptyBox
                  title="No new requests"
                  text="When someone wants to join, they show up here."
                />
              ) : (
                <>
                  <RequestList requests={requests} usual={usualWords} />
                  <p className="type-body-sm text-muted">
                    Accept sends a welcome email with the Discord link. Decline sends a kind reply.
                    You can change both first.
                  </p>
                </>
              )}
            </FocusKeeper>
          )}
          {answered.rows.length > 0 && <AnsweredList people={answered.rows} />}
          {answered.next && (
            <ButtonLink
              href={`/dashboard/inbox?before=${answered.next}` as Route}
              prefetch={false}
              variant="secondary"
              className="self-start"
            >
              Show older
            </ButtonLink>
          )}
        </PrivateSearch>
      </>
    )
  },
)
