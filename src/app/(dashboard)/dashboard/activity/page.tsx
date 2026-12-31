import type { Metadata, Route } from 'next'
import Form from 'next/form'
import { Yak } from '@/components/art/yak'
import { ButtonLink } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { FocusKeeper } from '@/components/dashboard/focus-keeper'
import { DashboardMessage } from '@/components/dashboard/message'
import { PageHead } from '@/components/dashboard/page-head'
import { Row, Rows } from '@/components/dashboard/row'
import { staffPage } from '@/components/dashboard/staff-page'
import { FilterChipLink } from '@/components/filter-chip'
import { SearchField } from '@/components/search-field'
import { activityLine, areas, type ActivityRow, type Area } from '@/features/staff/activity'
import { BringBack, DownloadActivity } from '@/features/staff/activity-buttons'
import { accountNames, activityBefore } from '@/features/staff/overview'
import { adminOnly } from '@/lib/auth/staff'
import { rightNow } from '@/lib/made-at'
import { formatDay, formatTime, nepalDay } from '@/lib/time'

export const metadata: Metadata = { title: 'Activity' }
export const instant = false

const atOnce = 50

function address(query: Record<string, string | undefined>) {
  const given = Object.entries(query).filter((pair): pair is [string, string] => Boolean(pair[1]))
  const search = new URLSearchParams(given).toString()
  return `/dashboard/activity${search && `?${search}`}` as Route
}

const areaChips = (Object.keys(areas) as Area[]).map((name) => ({ name, label: areas[name].label }))

type Returning = Parameters<typeof BringBack>[0]['table']

export default staffPage<PageProps<'/dashboard/activity'>>(adminOnly, async ({ searchParams }) => {
  const { before, show: wanted, q } = await searchParams
  const area = Object.keys(areas).find((name) => name === wanted) as Area | undefined
  const search = typeof q === 'string' ? q.trim().slice(0, 100) : ''
  const start = typeof before === 'string' && /^\d{1,15}$/.test(before) ? Number(before) : undefined
  const [rows, now] = await Promise.all([
    activityBefore(start, atOnce, { area, text: search }),
    rightNow(),
  ])
  const names = await accountNames(rows)
  const days = new Map<string, ActivityRow[]>()
  for (const row of rows) {
    const day = nepalDay(Date.parse(row.at))
    days.set(day, [...(days.get(day) ?? []), row])
  }
  const today = nepalDay(now)
  const yesterday = nepalDay(now - 24 * 60 * 60 * 1000)
  const nameOf = (day: string, { at }: ActivityRow) =>
    day === today ? 'Today' : day === yesterday ? 'Yesterday' : formatDay(at)
  const last = rows.at(-1)

  return (
    <>
      <PageHead
        title="Activity"
        text="Every change staff make on this website and to their own accounts. Nobody can edit this list. Lines are kept for two years. Check-ins are kept with their event instead."
      >
        <DownloadActivity area={area} text={search} />
      </PageHead>
      <div className="flex flex-col gap-4 desktop:flex-row desktop:items-center desktop:justify-between">
        <nav aria-label="Which changes" className="flex flex-wrap gap-2">
          {[{ name: undefined, label: 'All' }, ...areaChips].map(({ name, label }) => (
            <FilterChipLink
              key={label}
              selected={name === area}
              href={address({ show: name, q: search })}
              prefetch={false}
            >
              {label}
            </FilterChipLink>
          ))}
        </nav>
        <Form action={address({})} className="w-full tablet:max-w-80">
          {area && <input type="hidden" name="show" value={area} />}
          <SearchField
            key={search}
            label="Search a person or page"
            name="q"
            defaultValue={search}
            maxLength={100}
          />
        </Form>
      </div>
      <FocusKeeper label="Changes" className="grid grid-cols-1 gap-6">
        {rows.length === 0 && (
          <DashboardMessage
            heading="h2"
            title={search || area ? 'Nothing found' : 'Nothing here'}
            text={
              search || area
                ? 'Try another word, or look under All.'
                : 'The first change shows up here.'
            }
            art={<Yak pose="empty" />}
          />
        )}
        {[...days].map(([day, lines]) => (
          <Box key={day} title={nameOf(day, lines[0]!)}>
            <Rows>
              {lines.map((row) => {
                const { text, icon, fields } = activityLine(row, names)
                const back = row.can_return && 'You can bring it back for 30 days'
                return (
                  <Row
                    key={row.id}
                    icon={icon}
                    title={text}
                    text={[formatTime(row.at), fields, back].filter(Boolean).join('. ')}
                  >
                    {row.can_return && (
                      <BringBack
                        table={row.table_name as Returning}
                        id={Number(row.row_id)}
                        title={row.title || 'this'}
                      />
                    )}
                  </Row>
                )
              })}
            </Rows>
          </Box>
        ))}
      </FocusKeeper>
      {last && rows.length === atOnce && (
        <ButtonLink
          href={address({ show: area, q: search, before: String(last.id) })}
          prefetch={false}
          variant="secondary"
          className="self-start"
        >
          Show older
        </ButtonLink>
      )}
    </>
  )
})
