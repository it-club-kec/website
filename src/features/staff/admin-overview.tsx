import type { ReactNode } from 'react'
import { ButtonLink } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { Numbers } from '@/components/dashboard/numbers'
import { PageHead } from '@/components/dashboard/page-head'
import { Row, Rows } from '@/components/dashboard/row'
import type { IconName } from '@/components/icon-names'
import type { Route } from 'next'
import { rightNow } from '@/lib/made-at'
import { amount, formatAgo, formatShortDay, formatTime } from '@/lib/time'
import { activityLine } from './activity'
import { NextEventBox } from './next-event-box'
import {
  accountNames,
  adminNumbers,
  comingEvents,
  registrationNumbers,
  waitingFor,
} from './overview'

type Need = { icon: IconName; title: string; text: string; button?: { label: string; href: Route } }

const since = (at: string | undefined, now: number) =>
  at ? `The first one came: ${formatAgo(at, now).toLowerCase()}` : ''

/** `children` stand under the title. */
export async function AdminOverview({ children }: { children: ReactNode }) {
  const now = await rightNow()
  const [{ events, open }, registrations, numbers] = await Promise.all([
    comingEvents(now),
    registrationNumbers(now),
    adminNumbers(),
  ])
  const next = events[0]
  const { asking, joining, messages, drafts, toCheck, team, activity } = numbers
  const [waiting, names] = await Promise.all([next ? waitingFor(next) : 0, accountNames(activity)])

  const needs: Need[] = []
  if (asking) {
    needs.push({
      icon: 'person-add',
      title: `${amount(asking, 'person asks', 'people ask')} for access`,
      text: 'They want to work on this website',
      button: { label: 'Review', href: '/dashboard/people' },
    })
  }
  if (joining.count) {
    needs.push({
      icon: 'group',
      title: `${amount(joining.count, 'person wants', 'people want')} to join`,
      text: since(joining.since, now),
      button: { label: 'Review', href: '/dashboard/inbox' },
    })
  }
  if (messages.count) {
    needs.push({
      icon: 'mail',
      title: amount(messages.count, 'new message'),
      text: since(messages.since, now),
      button: { label: 'Read', href: '/dashboard/inbox/messages' },
    })
  }
  if (next && waiting) {
    needs.push({
      icon: 'event',
      title: `${next.title} is full`,
      text: `${amount(waiting, 'person is', 'people are')} waiting for a seat`,
    })
  }

  const hour = Number(formatTime(new Date(now).toISOString()).slice(0, 2))
  const partOfDay = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'

  return (
    <>
      <PageHead
        title={`Good ${partOfDay}`}
        text={
          needs.length
            ? `${amount(needs.length, 'thing needs', 'things need')} you today.`
            : 'Nothing needs you today.'
        }
      />
      {children}
      <div className="grid grid-cols-1 gap-6 desktop:grid-cols-[42fr_25fr]">
        <Box title="Needs you">
          {needs.length ? (
            <Rows>
              {needs.map(({ icon, title, text, button }) => (
                <Row key={title} strong icon={icon} title={title} text={text}>
                  {button && (
                    <ButtonLink href={button.href} prefetch={false} variant="secondary" size="md">
                      {button.label}
                    </ButtonLink>
                  )}
                </Row>
              ))}
            </Rows>
          ) : (
            <Quiet>Everything is answered.</Quiet>
          )}
        </Box>
        <NextEventBox event={next} now={now} />
      </div>
      <Numbers
        figures={[
          {
            label: 'Registrations',
            value: registrations.total,
            text: `${registrations.thisWeek} this week`,
          },
          {
            label: 'Events open',
            value: open.length,
            text: next ? `Next on ${formatShortDay(next.startsAt)}` : 'No event planned',
          },
          { label: 'Drafts', value: drafts, text: `${toCheck} ready to check` },
          {
            label: 'Members',
            value: team?.year_members[0]?.count ?? 0,
            text: team ? `In the team of ${team.slug.replace('-', '/')}` : 'No team yet',
          },
        ]}
      />
      <Box title="Just now">
        {activity.length ? (
          <Rows>
            {activity.map((row) => {
              const { text, icon } = activityLine(row, names)
              return <Row key={row.id} icon={icon} title={text} text={formatAgo(row.at, now)} />
            })}
          </Rows>
        ) : (
          <Quiet>Nobody changed anything yet.</Quiet>
        )}
        <ButtonLink
          href="/dashboard/activity"
          prefetch={false}
          variant="ghost"
          size="md"
          className="justify-self-start"
        >
          See all activity
        </ButtonLink>
      </Box>
    </>
  )
}

function Quiet({ children }: { children: ReactNode }) {
  return <p className="type-body-md text-muted">{children}</p>
}
