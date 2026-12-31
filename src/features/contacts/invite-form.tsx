'use client'

import { useEffect, useRef, useState, type MouseEvent } from 'react'
import type { z } from 'zod'
import { Alert } from '@/components/alert'
import { Button } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { Dialog } from '@/components/dialog'
import { Field, Select, TextArea } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import type { EventKind } from '@/features/events/event'
import type { ActionResult } from '@/lib/action-result'
import { formValues } from '@/lib/form-values'
import { amount, formatShortDay } from '@/lib/time'
import { useAction } from '@/lib/use-action'
import { previewInvitation, sendInvitation, testInvitation } from './actions'
import { audienceOf, filters, type Filter } from './contact'
import { focusTitle } from './focus-title'
import { inviteSchema } from './schema'

type Letter = z.input<typeof inviteSchema>
type InvitedEvent = { id: number; title: string; kind: EventKind; startsAt: string }
type Counts = Record<Filter, { canGet: number }>

const count = (number: number) => amount(number, 'person', 'people')

export function InviteForm({
  events,
  counts,
  invited,
}: {
  events: InvitedEvent[]
  counts: Counts
  /** For each event, how many people of a group were invited to it before. */
  invited: Record<number, Partial<Record<Filter, number>>>
}) {
  const say = useToast()
  const [round, setRound] = useState(0)
  const first = String(events[0]?.id ?? '')
  const [event, setEvent] = useState(first)
  /** Empty until somebody chooses: then the kind of the event does. */
  const [chosen, setChosen] = useState<Filter>()
  const before = (filter: Filter) => invited[Number(event)]?.[filter] ?? 0
  const reach = (filter: Filter) => counts[filter].canGet - before(filter)
  const isAnybodyNew = reach('all') > 0
  // What somebody chose stays, also when nobody is left in it. It never turns into a bigger group by itself.
  const groups = (Object.keys(filters) as Filter[]).filter(
    (filter) => reach(filter) > 0 || filter === chosen,
  )
  const kind = events.find(({ id }) => String(id) === event)?.kind ?? 'other'
  const to = chosen ?? (reach(audienceOf[kind]) > 0 ? audienceOf[kind] : 'all')
  const people = reach(to)

  // Enter in the subject also sends a form, so nothing goes out before the answer to this question.
  const [letter, setLetter] = useState<Letter | null>(null)
  const [isAsking, setIsAsking] = useState(false)
  const [problem, setProblem] = useState('')
  const send = useAction(
    sendInvitation,
    ({ people }) => {
      setIsAsking(false)
      setRound(round + 1)
      setChosen(undefined)
      say({ message: `${amount(people, 'email is', 'emails are')} on the way` })
    },
    ({ message, fields }) => {
      // The number in the question may be an old one now, so the person looks at the form again.
      setIsAsking(false)
      setProblem(Object.values(fields ?? {})[0] ?? message)
    },
  )
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (round) focusTitle(box.current)
  }, [round])

  const explain = ({ message, fields }: { message: string; fields?: Record<string, string> }) =>
    say({ message: Object.values(fields ?? {})[0] ?? message })
  const [seen, setSeen] = useState<{ subject: string; html: string } | null>(null)
  const [isLooking, setIsLooking] = useState(false)
  const preview = useAction(
    previewInvitation,
    (email) => {
      setSeen(email)
      setIsLooking(true)
    },
    explain,
  )
  const test = useAction(
    testInvitation,
    ({ email }) => say({ message: `Sent to ${email}` }),
    explain,
  )
  const withTyped =
    (run: (typed: { event: string; subject: string; words: string }) => void) =>
    ({ currentTarget }: MouseEvent<HTMLButtonElement>) => {
      const { subject, words } = formValues(currentTarget.form!)
      run({ event, subject: String(subject ?? ''), words: String(words ?? '') })
    }

  async function ask(typed: Letter): Promise<ActionResult<Letter>> {
    const { error } = inviteSchema.safeParse(typed)
    if (!error) return { ok: true, data: typed }
    const fields = Object.fromEntries(error.issues.map(({ path, message }) => [path[0], message]))
    return { ok: false, problem: 'invalid', message: 'Check the marked fields.', fields }
  }

  return (
    <Box title="Your invitation">
      <div ref={box} className="contents">
        <Form
          key={round}
          action={ask}
          requestId
          extra={{ people }}
          onDone={(checked) => {
            setLetter(checked)
            setProblem('')
            setIsAsking(true)
          }}
        >
          <div data-tour="invite-event">
            <Select
              label="Event"
              name="event"
              options={events.map(({ id, title, startsAt }) => ({
                value: String(id),
                label: `${title}, ${formatShortDay(startsAt)}`,
              }))}
              value={event}
              onChange={({ target }) => {
                setEvent(target.value)
                setProblem('')
              }}
              required
            />
          </div>
          {isAnybodyNew ? (
            <div data-tour="invite-people">
              <Select
                label="Who gets it"
                name="to"
                hint={[
                  people <= 0 && 'Nobody new in this group.',
                  'With the ones who said “Everything”. Blocked addresses are not counted.',
                  before(to) > 0 &&
                    `${count(before(to))} left out: they have an invitation to this event already.`,
                ]
                  .filter(Boolean)
                  .join(' ')}
                options={groups.map((filter) => ({
                  value: filter,
                  label: `${filters[filter]}, ${count(reach(filter))}`,
                }))}
                value={to}
                onChange={({ target }) => setChosen(target.value as Filter)}
                required
              />
            </div>
          ) : (
            <Alert title="Everybody on the list has an invitation to this event already" />
          )}
          <div data-tour="invite-words" className="grid grid-cols-1 gap-6">
            <Field label="Subject" name="subject" maxLength={120} autoComplete="off" required />
            <TextArea
              label="Your words"
              name="words"
              maxLength={2000}
              hint="The email adds the name, the date, the place, a button to the event and a link to leave the list."
              required
            />
          </div>
          {problem && <Alert tone="danger" title={problem} live />}
          <div data-tour="invite-buttons" className="flex flex-wrap gap-3">
            <SubmitButton size="md" disabled={people <= 0}>
              Send to {count(people)}
            </SubmitButton>
            <Button
              variant="secondary"
              size="md"
              loading={preview.pending}
              onClick={withTyped(preview.run)}
            >
              See the email
            </Button>
            <Button
              variant="secondary"
              size="md"
              loading={test.pending}
              onClick={withTyped(test.run)}
            >
              Send me a test
            </Button>
          </div>
        </Form>
        <Dialog open={isLooking} onClose={() => setIsLooking(false)} title={seen?.subject ?? ''}>
          {/* Without any right: no script runs in it and no link opens. */}
          <iframe
            title="The email"
            sandbox=""
            srcDoc={seen?.html}
            className="h-[60dvh] w-full border border-default"
          />
        </Dialog>
        <Dialog
          open={isAsking}
          onClose={() => setIsAsking(false)}
          title={`Send to ${count(letter?.people ?? 0)}?`}
          actions={
            <>
              <Button variant="secondary" onClick={() => setIsAsking(false)}>
                Cancel
              </Button>
              <Button loading={send.pending} onClick={() => letter && send.run(letter)}>
                Send
              </Button>
            </>
          }
        >
          <p className="text-muted">
            “{letter?.subject}” goes to {letter && filters[letter.to]}. This cannot be taken back.
          </p>
        </Dialog>
      </div>
    </Box>
  )
}
