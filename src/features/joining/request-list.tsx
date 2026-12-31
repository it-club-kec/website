'use client'

import { useState } from 'react'
import { Badge } from '@/components/badge'
import { Button, ButtonLink } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { TextArea } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import { CvLink } from './cv-link'
import { PersonLine } from './person-line'
import type { JoinRequest } from './staff'
import { answerRequest } from './staff-actions'

const answers = {
  accept: {
    title: (name: string) => `Accept ${name}?`,
    hint: 'A button to our Discord comes under it.',
    button: 'Accept and send',
    done: 'Request accepted',
  },
  decline: {
    title: (name: string) => `Decline ${name}?`,
    hint: 'A button to our events comes under it.',
    button: 'Decline and send',
    done: 'Request declined',
  },
}
type Answer = keyof typeof answers

/** Opens the mail program of the admin. The answer comes to them, so the site has no part in it. */
const mailTo = (email: string) =>
  `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Your request to join KEC IT Club')}` as const

/** `usual` are the words each answer starts with. */
export function RequestList({
  requests,
  usual,
}: {
  requests: JoinRequest[]
  usual: Record<Answer, string>
}) {
  const say = useToast()
  const [open, setOpen] = useState(false)
  const [asked, setAsked] = useState<{ answer: Answer; person: JoinRequest }>()
  const ask = (answer: Answer, person: JoinRequest) => {
    setAsked({ answer, person })
    setOpen(true)
  }
  const words = asked && answers[asked.answer]

  return (
    <>
      <ul className="grid grid-cols-1 gap-6">
        {requests.map((person) => (
          <li
            key={person.id}
            className="grid grid-cols-1 gap-3 border border-default bg-surface p-[min(1.5rem,6.25vw)] wrap-anywhere"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="min-w-0 type-heading-sm">{person.name}</h2>
              <Badge tone="brand">New</Badge>
            </div>
            <PersonLine person={person} />
            {person.message && <p className="whitespace-pre-line">{person.message}</p>}
            <div className="mt-1 flex flex-wrap gap-2">
              {person.hasCv && <CvLink id={person.id} name={person.name} />}
              <Button
                size="md"
                aria-label={`Accept ${person.name}`}
                onClick={() => ask('accept', person)}
              >
                Accept
              </Button>
              <ButtonLink
                variant="secondary"
                size="md"
                href={mailTo(person.email)}
                aria-label={`Ask something by email: ${person.name}`}
              >
                Ask something
              </ButtonLink>
              <Button
                variant="ghost"
                size="md"
                aria-label={`Decline ${person.name}`}
                onClick={() => ask('decline', person)}
              >
                Decline
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={words?.title(asked!.person.name) ?? ''}
      >
        {asked && words && (
          <Form
            action={({ reply }: { reply: string }) =>
              answerRequest({ id: asked.person.id, accept: asked.answer === 'accept', reply })
            }
            onDone={() => {
              setOpen(false)
              say({ message: words.done })
            }}
            actions={
              <>
                <Button variant="secondary" onClick={() => setOpen(false)}>
                  Not yet
                </Button>
                <SubmitButton>{words.button}</SubmitButton>
              </>
            }
          >
            <TextArea
              label="Email they get"
              name="reply"
              rows={8}
              maxLength={2000}
              defaultValue={`Hi ${asked.person.name},\n\n${usual[asked.answer]}`}
              hint={words.hint}
              required
            />
          </Form>
        )}
      </Dialog>
    </>
  )
}
