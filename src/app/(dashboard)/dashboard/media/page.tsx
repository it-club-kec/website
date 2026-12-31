import type { Metadata, Route } from 'next'
import { ButtonLink } from '@/components/button'
import { EmptyBox } from '@/components/dashboard/empty-box'
import { ListTools, type ListFilter } from '@/components/dashboard/list-tools'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { MediaGrid } from '@/features/media/media-grid'
import { MediaTabs } from '@/features/media/media-tabs'
import { MediaUpload } from '@/features/media/media-upload'
import { sitePictures, toPicture } from '@/features/media/queries'
import { isAdmin } from '@/lib/auth/rights'
import { anyStaff } from '@/lib/auth/staff'
import { sessionDb } from '@/lib/db/session'
import { listMonths } from '@/lib/db/months'
import { nothingIn, readWhen } from '@/lib/months'
import { searchWords } from '@/lib/search-words'
import { formatShortDay } from '@/lib/time'

export const metadata: Metadata = { title: 'Media' }
export const instant = false

const filters = [
  { show: undefined, label: 'All' },
  { show: 'mine', label: 'Yours' },
  { show: 'trash', label: 'Trash' },
] satisfies ListFilter[]

const aMonth = 30 * 24 * 60 * 60 * 1000

function address(query: Record<string, string | undefined>) {
  const given = Object.entries(query).filter((pair): pair is [string, string] => Boolean(pair[1]))
  const search = new URLSearchParams(given).toString()
  return `/dashboard/media${search && `?${search}`}` as Route
}

export default staffPage<PageProps<'/dashboard/media'>>(
  anyStaff,
  async ({ staff, searchParams }) => {
    const { show: wanted, q, before, when: month } = await searchParams
    const when = readWhen(month)
    const show = filters.find((filter) => filter.show && filter.show === wanted)?.show
    const text = searchWords(q)
    const start =
      typeof before === 'string' && /^\d{1,15}$/.test(before) ? Number(before) : undefined
    const mayChangeAll = isAdmin(staff.role)
    const fromOutside = staff.writerFrom === 'community'
    // The database lets everybody read what is on the site, so the list asks for the owner.
    const shownFilters = fromOutside ? filters.filter(({ show }) => show !== 'mine') : filters
    const inTrash = show === 'trash'
    // In the trash people find only what they can bring back.
    const owner =
      show === 'mine' || fromOutside || (inTrash && !mayChangeAll) ? staff.userId : undefined
    const [{ rows, more, total }, months] = await Promise.all([
      sitePictures(await sessionDb(), { text, before: start, owner, inTrash, when, withDay: true }),
      listMonths('media', { inTrash, owner }),
    ])
    const cards = rows.flatMap((row) =>
      toPicture(row).map((picture) => ({
        ...picture,
        version: row.version,
        addedAt: row.created_at ?? '',
        isMine: mayChangeAll || row.owner === staff.userId,
        goneOn:
          row.deleted_at &&
          formatShortDay(new Date(Date.parse(row.deleted_at) + aMonth).toISOString()),
      })),
    )
    return (
      <>
        <PageHead title="Media" text="Photos and covers used on the site." />
        <MediaTabs staff={staff} current="Pictures" />
        {!inTrash && <MediaUpload />}
        <ListTools
          label="Search in the descriptions"
          words={text}
          found={start ? undefined : total}
          filters={shownFilters}
          filtersLabel="Which pictures"
          show={show}
          months={months}
          when={when}
        >
          {cards.length > 0 ? (
            <MediaGrid cards={cards} />
          ) : (
            <EmptyBox
              {...(when
                ? nothingIn(when)
                : inTrash
                  ? { title: 'The trash is empty', text: 'What you delete stays here for 30 days.' }
                  : { title: 'No pictures yet', text: 'Drop your first photos in the box above.' })}
            />
          )}
          {more && (
            <ButtonLink
              href={address({ show, when, q: text, before: String(rows.at(-1)?.id) })}
              prefetch={false}
              variant="secondary"
              className="self-start"
            >
              Show older
            </ButtonLink>
          )}
        </ListTools>
      </>
    )
  },
)
