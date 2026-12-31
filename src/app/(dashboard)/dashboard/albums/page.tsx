import type { Metadata, Route } from 'next'
import { ContentRow } from '@/components/dashboard/content-list'
import { EmptyBox } from '@/components/dashboard/empty-box'
import { ListTools } from '@/components/dashboard/list-tools'
import { MonthGroups } from '@/components/dashboard/month-groups'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { Pagination } from '@/components/pagination'
import { eventPart } from '@/features/events/event-head'
import { NewAlbum, RestoreAlbum } from '@/features/gallery/album-buttons'
import { albumLists, albumsForStaff, type AlbumList } from '@/features/gallery/staff'
import { MediaTabs } from '@/features/media/media-tabs'
import { rightNow } from '@/lib/made-at'
import { listMonths } from '@/lib/db/months'
import { nothingIn, readWhen } from '@/lib/months'
import { searchWords } from '@/lib/search-words'
import { amount, formatAgo, formatDay } from '@/lib/time'

export const metadata: Metadata = { title: 'Albums' }
export const instant = false

const nothing: Record<AlbumList, { title: string; text: string }> = {
  all: {
    title: 'No albums yet',
    text: 'The photos of an event make one. You can also start here.',
  },
  draft: { title: 'No drafts', text: 'A new album is a draft until you publish it.' },
  trash: { title: 'The trash is empty', text: 'A deleted album stays here for 30 days.' },
}

const filters = (Object.keys(albumLists) as AlbumList[]).map((list) => ({
  show: list === 'all' ? undefined : list,
  label: albumLists[list],
}))

const address = (list: AlbumList, q: string, when: string | undefined, page: number) => {
  const query = new URLSearchParams({
    ...(list !== 'all' && { show: list }),
    ...(when && { when }),
    ...(q && { q }),
    ...(page > 1 && { page: String(page) }),
  }).toString()
  return `/dashboard/albums${query && `?${query}`}` as Route
}

export default staffPage<PageProps<'/dashboard/albums'>>(
  { right: 'events' },
  async ({ staff, searchParams }) => {
    const { show, q, when: month, page: asked } = await searchParams
    const words = searchWords(q)
    const list = typeof show === 'string' && show in albumLists ? (show as AlbumList) : 'all'
    const page = Math.min(Math.max(Math.trunc(Number(asked)) || 1, 1), 10_000)
    const when = readWhen(month)
    const [now, { rows, total, pages }, months] = await Promise.all([
      rightNow(),
      albumsForStaff(list, page, words, when),
      listMonths('albums', { inTrash: list === 'trash' }),
    ])
    return (
      <>
        <PageHead title="Media" text="Published albums show on /gallery.">
          <NewAlbum />
        </PageHead>
        <MediaTabs staff={staff} current="Albums" />
        <ListTools
          label="Title or year"
          words={words}
          found={total}
          filters={filters}
          filtersLabel="Which albums"
          show={list === 'all' ? undefined : list}
          months={months}
          when={when}
        >
          {rows.length > 0 ? (
            <MonthGroups
              label={`${albumLists[list]} albums`}
              rows={rows}
              dayOf={(album) => album.held_on}
            >
              {({ id, title, held_on, state, event, photos, deleted_at, updated_at }) => (
                <ContentRow
                  key={id}
                  heading="h3"
                  title={title}
                  href={
                    deleted_at
                      ? undefined
                      : event && !event.deleted_at
                        ? eventPart(event.id, 'photos')
                        : (`/dashboard/albums/${id}` as Route)
                  }
                  text={`${formatDay(held_on)}, ${amount(photos[0]?.count ?? 0, 'photo', 'photos')}`}
                  badge={
                    deleted_at
                      ? { label: 'Deleted', tone: 'neutral' }
                      : state === 'draft'
                        ? { label: 'Draft', tone: 'warning' }
                        : { label: 'Published', tone: 'success' }
                  }
                  edited={formatAgo(deleted_at ?? updated_at, now)}
                >
                  {deleted_at && <RestoreAlbum id={id} title={title} />}
                </ContentRow>
              )}
            </MonthGroups>
          ) : (
            <EmptyBox {...(when ? nothingIn(when) : nothing[list])} />
          )}
          <Pagination page={page} pages={pages} href={(to) => address(list, words, when, to)} />
        </ListTools>
      </>
    )
  },
)
