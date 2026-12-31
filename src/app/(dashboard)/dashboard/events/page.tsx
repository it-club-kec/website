import type { Metadata, Route } from 'next'
import { Yak } from '@/components/art/yak'
import type { BadgeTone } from '@/components/badge'
import { ButtonLink, IconLink } from '@/components/button'
import { ContentRow } from '@/components/dashboard/content-list'
import { ListTools } from '@/components/dashboard/list-tools'
import { MonthGroups } from '@/components/dashboard/month-groups'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { StateMessage } from '@/components/layout/state-message'
import { Pagination } from '@/components/pagination'
import { eventPart } from '@/features/events/event-head'
import { BringBack, EventMenu } from '@/features/events/event-menu'
import { eventsForStaff, lists, type List, type ListedEvent } from '@/features/events/staff'
import { rightNow } from '@/lib/made-at'
import { listMonths } from '@/lib/db/months'
import { nothingIn, readWhen } from '@/lib/months'
import { searchWords } from '@/lib/search-words'
import { formatAgo, formatDay } from '@/lib/time'

export const metadata: Metadata = { title: 'Events' }
export const instant = false

const nothing: Record<List, { title: string; text: string }> = {
  all: {
    title: 'No events yet',
    text: 'Add the first one. It shows on the website when you publish it.',
  },
  coming: { title: 'Nothing is coming', text: 'Published events show here until they are over.' },
  draft: { title: 'No drafts', text: 'A new event is a draft until you publish it.' },
  past: { title: 'No past events', text: 'A published event moves here when it is over.' },
  trash: { title: 'The trash is empty', text: 'A deleted event stays here for 30 days.' },
}

const filters = (Object.keys(lists) as List[]).map((list) => ({
  show: list === 'all' ? undefined : list,
  label: lists[list],
}))

const address = (list: List, q: string, when: string | undefined, page: number) => {
  const query = new URLSearchParams({
    ...(list !== 'all' && { show: list }),
    ...(when && { when }),
    ...(q && { q }),
    ...(page > 1 && { page: String(page) }),
  }).toString()
  return `/dashboard/events${query && `?${query}`}` as Route
}

function status(event: ListedEvent, now: number): { label: string; tone: BadgeTone } {
  const { state, ends_at, deleted_at, cancelled_at } = event
  if (deleted_at) return { label: 'Deleted', tone: 'neutral' }
  if (state === 'draft') return { label: 'Draft', tone: 'warning' }
  if (cancelled_at) return { label: 'Cancelled', tone: 'neutral' }
  return Date.parse(ends_at) > now
    ? { label: 'Published', tone: 'success' }
    : { label: 'Past', tone: 'neutral' }
}

export default staffPage<PageProps<'/dashboard/events'>>(
  { right: 'events' },
  async ({ searchParams }) => {
    const { show, q, when: month, page: asked } = await searchParams
    const words = searchWords(q)
    const list = typeof show === 'string' && show in lists ? (show as List) : 'all'
    const page = Math.min(Math.max(Math.trunc(Number(asked)) || 1, 1), 10_000)
    const when = readWhen(month)
    const now = await rightNow()
    const [{ rows, total, pages }, months] = await Promise.all([
      eventsForStaff(list, page, now, words, when),
      listMonths('events', { inTrash: list === 'trash' }),
    ])
    const newEvent = (size: 'md' | 'lg') => (
      <ButtonLink href="/dashboard/events/new" size={size}>
        New event
      </ButtonLink>
    )
    return (
      <>
        <PageHead title="Events" text="Everything on this list shows on /events when published.">
          <ButtonLink href="/dashboard/albums" variant="secondary" size="md">
            Albums
          </ButtonLink>
          {newEvent('md')}
        </PageHead>
        <ListTools
          label="Title, place, kind or year"
          words={words}
          found={total}
          filters={filters}
          filtersLabel="Which events"
          show={list === 'all' ? undefined : list}
          months={months}
          when={when}
        >
          {rows.length > 0 ? (
            <MonthGroups
              label={`${lists[list]} events`}
              rows={rows}
              dayOf={(event) => event.starts_at}
            >
              {(event) => (
                <ContentRow
                  key={event.id}
                  heading="h3"
                  title={event.title}
                  href={list === 'trash' ? undefined : eventPart(event.id, 'details')}
                  text={`${formatDay(event.starts_at)}, /events/${event.slug}`}
                  badge={status(event, now)}
                  edited={formatAgo(event.deleted_at ?? event.updated_at, now)}
                >
                  {list === 'trash' ? (
                    <BringBack id={event.id} title={event.title} />
                  ) : (
                    <>
                      <IconLink
                        href={eventPart(event.id, 'details')}
                        variant="ghost"
                        size="sm"
                        icon="edit"
                        label={`Edit ${event.title}`}
                      />
                      <EventMenu
                        event={{
                          id: event.id,
                          slug: event.slug,
                          title: event.title,
                          isPublished: event.state === 'published',
                          people: event.people[0]?.count ?? 0,
                          canCancel:
                            event.state === 'published' &&
                            !event.cancelled_at &&
                            Date.parse(event.starts_at) > now,
                        }}
                      />
                    </>
                  )}
                </ContentRow>
              )}
            </MonthGroups>
          ) : (
            <div className="border border-default bg-surface">
              <StateMessage
                {...(when ? nothingIn(when) : nothing[list])}
                art={<Yak pose={list === 'all' ? 'empty' : 'search'} />}
              >
                {list !== 'trash' && list !== 'past' && newEvent('lg')}
              </StateMessage>
            </div>
          )}
          <Pagination page={page} pages={pages} href={(to) => address(list, words, when, to)} />
        </ListTools>
      </>
    )
  },
)
