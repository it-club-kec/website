import type { Metadata, Route } from 'next'
import { ButtonLink } from '@/components/button'
import { PageHead } from '@/components/dashboard/page-head'
import { PrivateSearch } from '@/components/dashboard/private-search'
import { staffPage } from '@/components/dashboard/staff-page'
import { InboxTabs } from '@/features/inbox/inbox-tabs'
import { inboxCounts } from '@/features/inbox/queries'
import { DownloadList } from '@/features/joining/download-list'
import { findInWaiting } from '@/features/joining/find'
import { JoiningBox } from '@/features/joining/joining-box'
import { usualClosedText } from '@/features/joining/schema'
import { joiningNow, waitingPeople } from '@/features/joining/staff'
import { WaitingTable } from '@/features/joining/waiting-table'
import { mostFound } from '@/lib/search-schema'
import { amount } from '@/lib/time'

export const metadata: Metadata = { title: 'Joining' }
export const instant = false

const atOnce = 50

export default staffPage<PageProps<'/dashboard/inbox/joining'>>(
  { right: 'inbox' },
  async ({ searchParams }) => {
    const { from } = await searchParams
    const skip = typeof from === 'string' && /^\d{1,6}$/.test(from) ? Number(from) : 0
    const [{ isOpen, version, plan }, { waiting }, { people, total }] = await Promise.all([
      joiningNow(),
      inboxCounts(),
      waitingPeople(skip, atOnce),
    ])
    const last = people.at(-1)?.number ?? 0
    return (
      <>
        <PageHead title="Inbox" text="Choose when new members can join.">
          {total > 0 && <DownloadList />}
        </PageHead>
        <InboxTabs current="waiting" />
        <JoiningBox
          isOpen={isOpen}
          version={version}
          plan={plan}
          usualText={usualClosedText}
          waiting={waiting}
        />
        <section aria-labelledby="waiting-list" className="grid grid-cols-1 gap-4">
          <h2 id="waiting-list" className="type-heading-sm">
            Waiting list, {amount(total, 'person', 'people')}
          </h2>
          {people.length === 0 && (
            <p className="text-muted">
              While joining is closed, people can leave their email on the Join page.
            </p>
          )}
          {people.length > 0 && (
            <PrivateSearch label="Email" most={mostFound} find={findInWaiting}>
              <WaitingTable people={people} />
              <p className="type-body-sm text-muted">
                Showing {skip + 1} to {last} of {total}. People who were told are deleted after 30
                days.
              </p>
              <div className="flex flex-wrap gap-2 empty:hidden">
                {skip > 0 && (
                  <ButtonLink
                    href={`/dashboard/inbox/joining?from=${Math.max(0, skip - atOnce)}` as Route}
                    prefetch={false}
                    variant="secondary"
                    size="md"
                  >
                    Earlier
                  </ButtonLink>
                )}
                {last < total && (
                  <ButtonLink
                    href={`/dashboard/inbox/joining?from=${last}` as Route}
                    prefetch={false}
                    variant="secondary"
                    size="md"
                  >
                    Later
                  </ButtonLink>
                )}
              </div>
            </PrivateSearch>
          )}
        </section>
      </>
    )
  },
)
