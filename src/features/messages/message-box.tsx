'use client'

import { useState } from 'react'
import { Badge, type BadgeTone } from '@/components/badge'
import { Button } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { Dialog } from '@/components/dialog'
import { Select, TextArea, type Option } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { LeaveGuard } from '@/components/leave-guard'
import { ExternalLink } from '@/components/link'
import { useToast } from '@/components/toast'
import { EmailNote } from '@/features/inbox/email-note'
import { useAction } from '@/lib/use-action'
import type { MessageState, OpenMessage } from './staff'
import { giveMessage, replyToMessage, setMessageDone } from './staff-actions'

const badges: Record<MessageState, [string, BadgeTone]> = {
  new: ['New', 'brand'],
  answered: ['Answered', 'success'],
  done: ['Done', 'neutral'],
}

export function MessageBox({
  message: { id, name, email, topic, body, state, reply, assignedTo, emailState },
  sentAgo,
  readers,
  assignedName,
}: {
  message: OpenMessage
  sentAgo: string
  readers: Option[]
  assignedName: string | null
}) {
  const say = useToast()
  const [giving, setGiving] = useState(false)
  const [label, tone] = badges[state]
  const done = useAction(
    setMessageDone,
    () => say({ message: state === 'done' ? 'The message is open again' : 'Message done' }),
    ({ message }) => say({ message }),
  )
  const canReply = reply === null && state !== 'done'

  const others = (
    <>
      <Button variant="secondary" size="md" onClick={() => setGiving(true)}>
        Give to someone
      </Button>
      <Button
        variant="ghost"
        size="md"
        loading={done.pending}
        onClick={() => done.run({ id, done: state !== 'done' })}
      >
        {state === 'done' ? 'Open again' : 'Mark as done'}
      </Button>
    </>
  )

  return (
    <>
      <Box title={topic} side={<Badge tone={tone}>{label}</Badge>}>
        <p className="type-body-sm text-muted wrap-anywhere">
          {name},{' '}
          <ExternalLink look="inline" href={`mailto:${email}`}>
            {email}
          </ExternalLink>
          , {sentAgo}
          {assignedName && `. Given to ${assignedName}.`}
        </p>
        <p className="whitespace-pre-line wrap-anywhere">{body}</p>
        {reply !== null && (
          <div className="grid grid-cols-1 gap-2 border-l-4 border-strong pl-4">
            <h3 className="type-label-md">Our answer</h3>
            <p className="whitespace-pre-line wrap-anywhere">{reply}</p>
            <EmailNote state={emailState} />
          </div>
        )}
        {canReply ? (
          <Form
            action={({ reply }: { reply: string }) => replyToMessage({ id, reply })}
            onDone={() => say({ message: 'Your answer is on its way' })}
          >
            <LeaveGuard saved={null} />
            <TextArea
              label="Your reply"
              name="reply"
              maxLength={4000}
              defaultValue={`Hi ${name}, thank you for writing.\n\n`}
              hint="It is sent from the club email."
              required
            />
            <div className="flex flex-wrap gap-2">
              <SubmitButton size="md">Send reply</SubmitButton>
              {others}
            </div>
          </Form>
        ) : (
          <div className="flex flex-wrap gap-2">{others}</div>
        )}
      </Box>
      <Dialog open={giving} onClose={() => setGiving(false)} title="Who answers this message?">
        <Form
          action={({ to }: { to: string }) => giveMessage({ id, to })}
          onDone={() => {
            setGiving(false)
            say({ message: 'Saved' })
          }}
          actions={
            <>
              <Button variant="secondary" onClick={() => setGiving(false)}>
                Cancel
              </Button>
              <SubmitButton>Save</SubmitButton>
            </>
          }
        >
          <Select
            label="Person"
            name="to"
            options={readers}
            placeholder="Nobody yet"
            defaultValue={assignedTo ?? ''}
            hint="Only people with the inbox are here. Tell the person yourself, we send no email about it."
          />
        </Form>
      </Dialog>
    </>
  )
}
