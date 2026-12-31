import type { Metadata } from 'next'
import { Alert } from '@/components/alert'
import { Badge } from '@/components/badge'
import { ButtonLink } from '@/components/button'
import { RegistrationStatus } from '@/components/cards/registration-status'
import { staffPage } from '@/components/dashboard/staff-page'
import { PageTop } from '@/components/layout/page-top'
import { eventKinds } from '@/features/events/event'
import { EventBody } from '@/features/events/event-body'
import { EventFacts } from '@/features/events/event-facts'
import { eventPart } from '@/features/events/event-head'
import { eventOr404, forVisitors } from '@/features/events/staff'
import { signUpNow } from '@/features/registration/sign-up-now'
import { rightNow } from '@/lib/made-at'

export const metadata: Metadata = { title: 'Preview of an event' }
export const instant = false

/** The public page of a draft, without the form. */
export default staffPage<PageProps<'/dashboard/events/[id]/preview'>>(
  { right: 'events' },
  async ({ params }) => {
    const event = await eventOr404(params)
    const [now, { blocks, schedule }] = await Promise.all([rightNow(), forVisitors(event)])
    const { id, title, place, startsAt, endsAt, details } = event
    const { state, ...sign } = signUpNow(event, now)
    return (
      <>
        <Alert title="This is how the saved version looks">
          <p className="mb-3">Only the team can see it until it is published.</p>
          <ButtonLink href={eventPart(id, 'details')} variant="secondary" size="md">
            Go on editing
          </ButtonLink>
        </Alert>
        <div className="min-w-0 bg-page wrap-anywhere">
          <PageTop
            tone="brand"
            mark
            label={<Badge>{eventKinds[details.kind]}</Badge>}
            title={title}
            intro={details.summary}
          />
          <div className="page-width flex flex-col gap-10 section-space">
            <section
              aria-label="Date, place and sign-up"
              className="grid grid-cols-1 gap-6 border border-default bg-surface p-[min(1.5rem,7.5vw)]"
            >
              <EventFacts startsAt={startsAt} endsAt={endsAt} place={place} />
              {state === 'none' ? (
                <p>
                  {sign.title}. {sign.message}
                </p>
              ) : (
                <RegistrationStatus
                  state={state}
                  label={sign.label}
                  title={sign.title}
                  message={sign.message}
                />
              )}
            </section>
            <EventBody blocks={blocks} schedule={schedule} endsAt={endsAt} madeAt={now} />
          </div>
        </div>
      </>
    )
  },
)
