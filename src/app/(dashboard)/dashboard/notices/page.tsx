import type { Metadata, Route } from 'next'
import { ButtonLink, IconLink } from '@/components/button'
import { ContentRow } from '@/components/dashboard/content-list'
import { EmptyBox } from '@/components/dashboard/empty-box'
import { FocusKeeper } from '@/components/dashboard/focus-keeper'
import { ListTools } from '@/components/dashboard/list-tools'
import { MonthGroups } from '@/components/dashboard/month-groups'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { NoticeMenu } from '@/features/site/notice-menu'
import { staffNotices, type NoticeFilter } from '@/features/site/notice-staff'
import { noticeStatus, statusLooks } from '@/features/site/notice-words'
import { rightNow } from '@/lib/made-at'
import { listMonths } from '@/lib/db/months'
import { nothingIn, readWhen } from '@/lib/months'
import { searchWords } from '@/lib/search-words'
import { formatIn, formatMoment } from '@/lib/time'

export const metadata: Metadata = { title: 'Notices' }
export const instant = false

const filters: { show?: NoticeFilter; label: string }[] = [
  { label: 'All' },
  { show: 'on', label: 'On now' },
  { show: 'planned', label: 'Planned' },
  { show: 'ended', label: 'Ended' },
  { show: 'draft', label: 'Draft' },
  { show: 'trash', label: 'Trash' },
]
const address = (values: Record<string, string>) =>
  `/dashboard/notices?${new URLSearchParams(values)}` as Route

export default staffPage<PageProps<'/dashboard/notices'>>(
  { right: 'pages' },
  async ({ searchParams }) => {
    const [query, now] = await Promise.all([searchParams, rightNow()])
    const show = filters.find((filter) => filter.show && filter.show === query.show)?.show
    const page = /^\d{1,3}$/.test(String(query.page)) ? Number(query.page) : 0
    const words = searchWords(query.q)
    const when = readWhen(query.when)
    const [{ notices, total, more }, months] = await Promise.all([
      staffNotices(show, now, page, words, when),
      listMonths('notices', { inTrash: show === 'trash' }),
    ])
    const write = (
      <ButtonLink href="/dashboard/notices/new" size="md">
        New notice
      </ButtonLink>
    )
    return (
      <>
        <PageHead
          title="Notices"
          text="Pop-ups on Home, and the strip on Home. Nothing is posted to Discord."
        >
          <ButtonLink href="/dashboard/notices/strip" variant="secondary" size="md">
            Home strip
          </ButtonLink>
          {write}
        </PageHead>
        <ListTools
          label="Title, words or year"
          words={words}
          found={total}
          filters={filters}
          filtersLabel="Which notices"
          show={show}
          months={months}
          when={when}
        >
          <FocusKeeper label="Notices" className="grid grid-cols-1">
            {notices.length > 0 ? (
              <MonthGroups label="Notices" rows={notices} dayOf={(notice) => notice.startsAt}>
                {(notice) => {
                  const { id, title, startsAt, endsAt, inTrash } = notice
                  const status = noticeStatus(notice, now)
                  const href = `/dashboard/notices/${id}` as Route
                  return (
                    <ContentRow
                      key={id}
                      heading="h3"
                      title={title}
                      href={inTrash ? undefined : href}
                      text={`${formatMoment(startsAt)} to ${formatMoment(endsAt)}`}
                      badge={statusLooks[status]}
                      edited={
                        {
                          on: 'Shows on Home',
                          planned: `Starts ${formatIn(startsAt, now)}`,
                          ended: 'Shows nowhere',
                          draft: 'Shows nowhere',
                        }[inTrash ? 'draft' : status]
                      }
                    >
                      {!inTrash && (
                        <IconLink
                          href={href}
                          prefetch={false}
                          icon="edit"
                          label={`Edit ${title}`}
                          variant="ghost"
                          size="sm"
                        />
                      )}
                      <NoticeMenu notice={{ id, title, status, inTrash }} />
                    </ContentRow>
                  )
                }}
              </MonthGroups>
            ) : when ? (
              <EmptyBox {...nothingIn(when)} />
            ) : show ? (
              <EmptyBox
                title={show === 'trash' ? 'The trash is empty' : 'Nothing here'}
                text={
                  show === 'trash'
                    ? 'What you delete stays here for 30 days.'
                    : 'Look under All, or write a new one.'
                }
              />
            ) : (
              <EmptyBox title="No notices yet" text="Write one when something is worth a pop-up.">
                {write}
              </EmptyBox>
            )}
          </FocusKeeper>
          {more && (
            <ButtonLink
              href={address({
                ...(show && { show }),
                ...(when && { when }),
                ...(words && { q: words }),
                page: String(page + 1),
              })}
              prefetch={false}
              variant="secondary"
              className="justify-self-start self-start"
            >
              Show older
            </ButtonLink>
          )}
        </ListTools>
        <p className="type-body-sm text-muted">
          Only one notice shows at a time. The newest one comes first.
        </p>
      </>
    )
  },
)
