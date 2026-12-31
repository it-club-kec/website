'use client'

import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useState, type RefObject } from 'react'
import { Alert } from '@/components/alert'
import { Button } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { Field, TextArea } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import type { LeaveAsker } from '@/components/leave-guard'
import { Menu, type MenuItem } from '@/components/menu'
import { useToast } from '@/components/toast'
import { useAction } from '@/lib/use-action'
import { amount } from '@/lib/time'
import { cancelEvent, changeEvent, copyEvent } from './actions'

export type MenuEvent = {
  id: number
  slug: string
  title: string
  isPublished: boolean
  /** Who has a seat or waits for one. */
  people: number
  /** Published, not cancelled yet, and it did not start. */
  canCancel?: boolean
}

type Question = 'take-back' | 'delete' | 'copy' | 'cancel'

const questions = {
  'take-back': {
    title: 'Take this event off the site?',
    text: 'The page disappears from the website at once and the event is a draft again.',
    button: 'Take off the site',
    done: 'The event is a draft again',
  },
  delete: {
    title: 'Delete this event?',
    text: 'It goes to the trash for 30 days. You can bring it back from there.',
    button: 'Delete',
    done: 'The event is in the trash',
  },
}

/** Everything that can be done to an event without opening it, for a line in the list. */
export function EventMenu({ event }: { event: MenuEvent }) {
  const { button, dialogs } = useEventMenu(event, true)
  return (
    <>
      {button}
      {dialogs}
    </>
  )
}

/**
 * Two parts, because a page that is one large form has to put the dialogs outside of it.
 * `guard` belongs to that form. It asks before an answer here takes the form away.
 */
export function useEventMenu(
  event: MenuEvent,
  inList = false,
  guard?: RefObject<LeaveAsker | null>,
) {
  const { id, slug, title, isPublished, people, canCancel } = event
  const [question, setQuestion] = useState<Question>('copy')
  const [isOpen, setIsOpen] = useState(false)
  const say = useToast()
  const router = useRouter()
  const close = () => setIsOpen(false)
  const ask = (next: Question) => () => {
    const go = () => {
      setQuestion(next)
      setIsOpen(true)
    }
    const leaves = next === 'delete' || next === 'copy'
    if (!leaves || !guard?.current) return go()
    guard.current.ask({ go, title: 'Go on without saving?', button: 'Go on' })
  }
  const publish = useAction(
    changeEvent,
    () => say({ message: 'Published. It is on the website now.' }),
    ({ message }) => say({ message }),
  )
  const change = useAction(changeEvent, () => {
    close()
    if (question === 'copy' || question === 'cancel') return
    say({ message: questions[question].done })
    if (question === 'delete' && !inList) router.push('/dashboard/events')
  })

  const items: MenuItem[] = [
    ...(isPublished && inList
      ? [{ label: 'See the page', icon: 'visibility', href: `/events/${slug}` as Route } as const]
      : []),
    ...(isPublished
      ? [
          {
            label: 'Take off the site',
            icon: 'visibility-off',
            onSelect: ask('take-back'),
          } as const,
        ]
      : inList
        ? [
            {
              label: 'Publish',
              icon: 'visibility',
              onSelect: () => publish.run({ id, to: 'publish' }),
            } as const,
          ]
        : []),
    { label: 'Copy to another day', icon: 'content-copy', onSelect: ask('copy') },
    ...(canCancel
      ? [
          {
            label: 'Cancel this event',
            icon: 'close',
            danger: true,
            onSelect: ask('cancel'),
          } as const,
        ]
      : []),
    { label: 'Delete', icon: 'delete', danger: true, onSelect: ask('delete') },
  ]
  const cancel = (
    <Button variant="secondary" onClick={close}>
      Cancel
    </Button>
  )
  const button = (
    <Menu
      label={inList ? `More for ${title}` : 'More'}
      items={items}
      size={inList ? 'sm' : 'md'}
      variant={inList ? 'ghost' : 'secondary'}
    />
  )
  const dialogs = (
    <>
      {question === 'copy' ? (
        <Dialog open={isOpen} onClose={close} title="Copy to another day">
          <Form
            action={(values: { title: string; date: string }) => copyEvent({ id, ...values })}
            onDone={(copy) => {
              close()
              say({ message: 'Copied. This is the new draft.' })
              router.push(`/dashboard/events/${copy.id}/details` as Route)
            }}
            actions={
              <>
                {cancel}
                <SubmitButton>Copy</SubmitButton>
              </>
            }
          >
            <p className="text-muted">
              The copy is a draft with the same text, schedule and settings. All times move to the
              new day. Nobody is signed up for it, and a Google Form does not come along.
            </p>
            <Field label="Title" name="title" defaultValue={title} maxLength={120} required />
            <Field label="Date" name="date" type="date" required />
          </Form>
        </Dialog>
      ) : question === 'cancel' ? (
        <Dialog open={isOpen} onClose={close} title="Cancel this event?">
          <Form
            action={(values: { reason: string }) => cancelEvent({ id, ...values })}
            onDone={({ people }) => {
              close()
              say({
                message:
                  people > 0
                    ? `Cancelled. ${amount(people, 'person gets', 'people get')} an email.`
                    : 'Cancelled. Nobody had signed up.',
              })
            }}
            actions={
              <>
                <Button variant="secondary" onClick={close}>
                  Keep the event
                </Button>
                <SubmitButton variant="danger">Cancel the event</SubmitButton>
              </>
            }
          >
            <Alert
              tone="warning"
              title={
                people > 0
                  ? `${amount(people, 'person gets', 'people get')} an email now`
                  : 'Nobody has signed up yet'
              }
            >
              This cannot be taken back. The event stays on the website as cancelled, with your
              reason.
            </Alert>
            {/* Several lines, so Enter makes a new line and never sends. */}
            <TextArea
              label="Why?"
              name="reason"
              hint="People read this in the email and on the website."
              maxLength={500}
              required
            />
          </Form>
        </Dialog>
      ) : (
        <Dialog
          open={isOpen}
          onClose={close}
          title={questions[question].title}
          actions={
            <>
              {cancel}
              <Button
                variant={question === 'delete' ? 'danger' : 'primary'}
                loading={change.pending}
                onClick={() => change.run({ id, to: question })}
              >
                {questions[question].button}
              </Button>
            </>
          }
        >
          <p className="text-muted">{questions[question].text}</p>
          {people > 0 && (
            <Alert tone="warning" title={`${amount(people, 'person', 'people')} signed up`}>
              They get no email about this. Write to them first.
            </Alert>
          )}
          {change.message && <Alert tone="danger" title={change.message} live />}
        </Dialog>
      )}
    </>
  )
  return { button, dialogs }
}

export function BringBack({ id, title }: { id: number; title: string }) {
  const say = useToast()
  const { run, pending } = useAction(
    changeEvent,
    () => say({ message: 'The event is back as a draft' }),
    ({ message }) => say({ message }),
  )
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={pending}
      aria-label={`Bring back ${title}`}
      onClick={() => run({ id, to: 'bring-back' })}
    >
      Bring back
    </Button>
  )
}
