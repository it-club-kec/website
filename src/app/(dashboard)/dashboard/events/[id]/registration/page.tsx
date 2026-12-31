import type { Metadata } from 'next'
import { staffPage } from '@/components/dashboard/staff-page'
import { eventLine } from '@/features/events/event-head'
import { RegistrationForm } from '@/features/events/registration-form'
import { SignUpBoxes } from '@/features/events/sign-up-boxes'
import { eventOr404 } from '@/features/events/staff'
import { siteSettings } from '@/features/site/queries'
import { rightNow } from '@/lib/made-at'

export const metadata: Metadata = { title: 'Registration for an event' }
export const instant = false

export default staffPage<PageProps<'/dashboard/events/[id]/registration'>>(
  { right: 'events' },
  async ({ params }) => {
    const event = await eventOr404(params)
    const { id, version, slug, title, isPublished, registration, startsAt, endsAt, waiting } = event
    const [now, { registrationOn }] = await Promise.all([rightNow(), siteSettings()])
    // Nobody counts the answers of a Google Form, so the public page shows no limit either.
    const shown =
      registration.way === 'google' ? { ...registration, seatLimit: null } : registration
    return (
      <RegistrationForm
        key={id}
        event={{ id, version, slug, title, isPublished, text: eventLine(event) }}
        registration={registration}
        side={
          <SignUpBoxes
            id={id}
            event={{ startsAt, endsAt, registration: shown }}
            isPublished={isPublished}
            isOn={registrationOn}
            waiting={waiting}
            madeAt={now}
          />
        }
      />
    )
  },
)
