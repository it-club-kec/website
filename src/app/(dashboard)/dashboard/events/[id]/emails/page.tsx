import type { Metadata } from 'next'
import { Box } from '@/components/dashboard/box'
import { Row, Rows } from '@/components/dashboard/row'
import { MailboxRest } from '@/components/mailbox-rest'
import { sendRestFromMailbox } from '@/features/events/actions'
import { staffPage } from '@/components/dashboard/staff-page'
import type { IconName } from '@/components/icon-names'
import { EventHead, eventLine } from '@/features/events/event-head'
import { eventOr404, mailboxRest } from '@/features/events/staff'
import { TellButton } from '@/features/events/tell-people'
import { emailsOf, lettersOf, peopleOf } from '@/features/registration/people'
import { countStates, emailStates, worst } from '@/features/registration/person'
import { audiences, type Audience } from '@/features/registration/staff-schema'
import { WriteForm } from '@/features/registration/write-form'
import { rightNow } from '@/lib/made-at'
import { amount, formatMoment } from '@/lib/time'

export const metadata: Metadata = { title: 'Emails of an event' }
export const instant = false

const automatic: { kind: string; title: string; when: string; icon: IconName }[] = [
  {
    kind: 'seat',
    title: 'Seat saved',
    when: 'Right after someone signs up.',
    icon: 'confirmation-number',
  },
  {
    kind: 'waiting',
    title: 'On the waiting list',
    when: 'Right after someone signs up and all seats are taken.',
    icon: 'group',
  },
  {
    kind: 'free_seat',
    title: 'A seat is free',
    when: 'To the next person waiting, when someone gives a seat back.',
    icon: 'person-add',
  },
  {
    kind: 'reminder',
    title: 'Reminder',
    when: '3 days, 1 day or 3 hours before, as each person chose.',
    icon: 'schedule',
  },
  {
    kind: 'event_changed',
    title: 'Time or place changed',
    when: 'When you change it. We ask you first.',
    icon: 'event',
  },
  {
    kind: 'event_cancelled',
    title: 'Event cancelled',
    when: 'When you cancel it, with your reason.',
    icon: 'close',
  },
  {
    kind: 'how_was_it',
    title: 'How was it?',
    when: 'After the event, when you ask on the page “Feedback”.',
    icon: 'mail',
  },
]

const problems = {
  blocked: 'Gets nothing from us any more. An earlier email came back or was marked as spam.',
  bounced: 'An email came back. The address may have a mistake in it.',
  failed: 'An email could not be sent.',
  unknown: 'An email may have arrived. The email service gave no clear answer.',
}

export default staffPage<PageProps<'/dashboard/events/[id]/emails'>>(
  { right: 'events' },
  async ({ params }) => {
    const event = await eventOr404(params)
    const { id, title } = event
    const now = await rightNow()
    const hasStarted = Date.parse(event.startsAt) <= now
    const [emails, letters, people, rest] = await Promise.all([
      emailsOf(id),
      lettersOf(id),
      peopleOf(id),
      mailboxRest(id),
    ])
    const counts = (kind: string, letter: number | null = null) =>
      countStates(
        emails
          .filter((email) => email.kind === kind && email.letter === letter)
          .map(({ state }) => state),
      )
    const inTrouble = people.flatMap(({ id, name, email, state }) => {
      const word = worst(emails.filter(({ person }) => person === id).map(({ state }) => state))
      return state !== 'cancelled' && word && word in problems
        ? [{ id, name, email, word: word as keyof typeof problems }]
        : []
    })
    const seats = people.filter(({ state }) => state === 'seat')
    const waiting = people.filter(({ state }) => state === 'waiting').length
    return (
      <>
        <EventHead id={id} title={title} text={eventLine(event)} current="emails" />
        <div className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[42fr_25fr]">
          <div className="grid min-w-0 grid-cols-1 gap-6">
            {inTrouble.length > 0 && (
              <Box title="Did not arrive">
                <Rows>
                  {inTrouble.map(({ id, name, email, word }) => (
                    <Row
                      key={id}
                      icon="error"
                      title={`${name}, ${email}`}
                      text={`${emailStates[word].label}. ${problems[word]}`}
                    />
                  ))}
                </Rows>
              </Box>
            )}
            <Box title="Sent for you">
              <Rows>
                {automatic.map(({ kind, title, when, icon }) => (
                  <Row key={kind} icon={icon} title={title} text={when}>
                    <span className="type-body-sm text-muted">{counts(kind) || 'None yet'}</span>
                  </Row>
                ))}
              </Rows>
              {event.isPublished && !event.isCancelled && !hasStarted && event.people > 0 && (
                <TellButton id={id} people={event.people} />
              )}
            </Box>
            {rest && rest.waiting > 0 && (
              <Box title="Waiting for tomorrow">
                <MailboxRest id={id} {...rest} send={sendRestFromMailbox} />
              </Box>
            )}
            {letters.length > 0 && (
              <Box title="What you wrote">
                <Rows>
                  {letters.map(({ id, subject, audience, people, created_at }) => (
                    <Row
                      key={id}
                      icon="mail"
                      title={subject}
                      text={`${formatMoment(created_at)}, ${audiences[audience as Audience].toLowerCase()}, ${amount(people, 'person', 'people')}`}
                    >
                      <span className="type-body-sm text-muted">
                        {counts('event_letter', id) || 'None yet'}
                      </span>
                    </Row>
                  ))}
                </Rows>
              </Box>
            )}
          </div>
          <Box title="Write to people">
            <WriteForm
              key={id}
              event={id}
              people={{
                seat: seats.length,
                waiting,
                everyone: waiting > 0 ? seats.length + waiting : 0,
                came: seats.filter(({ isHere }) => isHere).length,
              }}
            />
          </Box>
        </div>
      </>
    )
  },
)
