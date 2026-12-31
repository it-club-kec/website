'use client'

import { Button } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { Field, TextArea } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { amount } from '@/lib/time'
import type { NewCode } from './code-panel'
import { addTeam } from './team-actions'

export function AddTeam({
  event,
  teamSize,
  open,
  onClose,
  onAdded,
}: {
  event: number
  teamSize: number
  open: boolean
  onClose: () => void
  onAdded: (made: NewCode) => void
}) {
  return (
    <Dialog open={open} onClose={onClose} title="Add a team">
      <Form
        action={addTeam}
        extra={{ event, ...(teamSize === 1 && { others: '' }) }}
        requestId
        onDone={onAdded}
        actions={
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <SubmitButton>Add the team</SubmitButton>
          </>
        }
      >
        <p className="text-muted">
          For a team that comes late. It works after sign-up has closed, and when all places are
          taken.
        </p>
        <Field
          label="Team name"
          name="team"
          hint="Everyone can see this name."
          autoComplete="off"
          maxLength={40}
          required
        />
        <Field label="Team leader’s name" name="name" autoComplete="off" maxLength={80} required />
        <Field
          label="Team leader’s email"
          name="email"
          type="email"
          hint="You can leave this empty."
          autoComplete="off"
          maxLength={254}
        />
        {teamSize > 1 && (
          <TextArea
            label="Who else is in the team?"
            name="others"
            rows={3}
            hint={`One name on each line, up to ${amount(teamSize - 1, 'more person', 'more people')}.`}
          />
        )}
      </Form>
    </Dialog>
  )
}
