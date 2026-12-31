import type { Route } from 'next'
import { notFound } from 'next/navigation'
import { ButtonLink } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { EmptyBox } from '@/components/dashboard/empty-box'
import { FocusKeeper } from '@/components/dashboard/focus-keeper'
import { PageHead } from '@/components/dashboard/page-head'
import { PrivateSearch } from '@/components/dashboard/private-search'
import { InboxTabs } from '@/features/inbox/inbox-tabs'
import { rightNow } from '@/lib/made-at'
import { mostFound } from '@/lib/search-schema'
import { formatAgoInside } from '@/lib/time'
import { findInMessages } from './find'
import { MessageBox } from './message-box'
import { messagesPath as path, MessageRows } from './message-rows'
import { inboxPeople, messageList, oneMessage } from './staff'

/** The list, and one message next to it: the one with this `id`, or the newest that waits. */
export async function MessagesScreen({ id, before }: { id?: number; before?: number }) {
  const [{ waiting, handled, next }, people, now] = await Promise.all([
    messageList(before),
    inboxPeople(),
    rightNow(),
  ])
  const openId = id ?? waiting[0]?.id
  const message = openId ? await oneMessage(openId) : null
  if (id && !message) notFound()

  const names = new Map(people.map(({ user_id, name }) => [user_id, name]))
  const readers = people.filter(({ can_answer }) => can_answer)

  return (
    <>
      <PageHead title="Inbox" text="Everything people send to the club, in one place." />
      <InboxTabs current="messages" />
      {waiting.length + handled.length === 0 && !message ? (
        <EmptyBox title="No messages" text="What people write on the Contact page shows up here." />
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[27fr_40fr]">
          <Box title="Messages">
            <PrivateSearch label="Name, email or words" most={mostFound} find={findInMessages}>
              <MessageRows
                rows={[...waiting, ...handled]}
                openId={openId}
                people={people}
                now={now}
              />
              {next && (
                <ButtonLink
                  href={`${path}?before=${next}` as Route}
                  prefetch={false}
                  variant="ghost"
                  size="md"
                  className="justify-self-start"
                >
                  Show older
                </ButtonLink>
              )}
            </PrivateSearch>
          </Box>
          {message && (
            <FocusKeeper
              id="message"
              label="The open message"
              className="scroll-mt-4 outline-none desktop:scroll-mt-80"
            >
              <MessageBox
                key={message.id}
                message={message}
                sentAgo={formatAgoInside(message.createdAt, now)}
                readers={readers.map(({ user_id, name }) => ({ value: user_id, label: name }))}
                assignedName={
                  message.assignedTo ? (names.get(message.assignedTo) ?? 'Someone') : null
                }
              />
            </FocusKeeper>
          )}
        </div>
      )}
    </>
  )
}
