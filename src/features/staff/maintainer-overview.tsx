import type { ReactNode } from 'react'
import { Badge } from '@/components/badge'
import { Box } from '@/components/dashboard/box'
import { Numbers } from '@/components/dashboard/numbers'
import { PageHead } from '@/components/dashboard/page-head'
import { Row, Rows } from '@/components/dashboard/row'
import { eventKinds } from '@/features/events/event'
import { rightNow } from '@/lib/made-at'
import { amount, formatShortDay, formatMoment } from '@/lib/time'
import { NextEventBox } from './next-event-box'
import { comingEvents, registrationNumbers } from './overview'

/** `children` stand under the title. */
export async function MaintainerOverview({ children }: { children: ReactNode }) {
  const now = await rightNow()
  const [{ events, open }, registrations] = await Promise.all([
    comingEvents(now),
    registrationNumbers(now),
  ])
  const [next, ...later] = events
  return (
    <>
      <PageHead title="Hello, maintainer" text="You run events: dates, scores and registrations." />
      {children}
      <Numbers
        figures={[
          {
            label: 'Events planned',
            value: events.length,
            text: next ? `Next on ${formatShortDay(next.startsAt)}` : 'No event planned',
          },
          { label: 'Events open', value: open.length, text: 'People can register now' },
          {
            label: 'Registrations',
            value: registrations.total,
            text: `${registrations.thisWeek} this week`,
          },
        ]}
      />
      <div className="grid grid-cols-1 gap-6 desktop:grid-cols-[2fr_1fr]">
        <Box title="Later">
          {later.length ? (
            <Rows>
              {later.slice(0, 5).map(({ slug, title, kind, startsAt, registration }) => (
                <Row
                  key={slug}
                  strong
                  icon="event"
                  title={title}
                  text={`${formatMoment(startsAt)}, ${amount(registration.seatsTaken, 'registration')}`}
                >
                  <Badge>{eventKinds[kind]}</Badge>
                </Row>
              ))}
            </Rows>
          ) : (
            <p className="type-body-md text-muted">Nothing is planned after the next event.</p>
          )}
        </Box>
        <NextEventBox event={next} now={now} />
      </div>
    </>
  )
}
