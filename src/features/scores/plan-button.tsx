'use client'

import { useState } from 'react'
import { Alert } from '@/components/alert'
import { Button } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { Field, Select, type Option } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import { arenaNames, type Arena } from '@/features/dristi/arena'
import { planArena } from './festival-actions'

export function PlanButton({
  festival,
  arena,
  now,
  options,
}: {
  festival: number
  arena: Arena
  now: { event: number; teamSize: number } | null
  options: Option[]
}) {
  const [isOpen, setIsOpen] = useState(false)
  const say = useToast()
  const name = arenaNames[arena]
  const close = () => setIsOpen(false)
  return (
    <>
      <Button
        variant={now ? 'secondary' : 'primary'}
        size="md"
        onClick={() => setIsOpen(true)}
        aria-label={now ? `Change the event for ${name}` : `Choose the event for ${name}`}
      >
        {now ? 'Change' : 'Choose'}
      </Button>
      <Dialog open={isOpen} onClose={close} title={`${name} of this festival`}>
        <Form
          action={(typed: { event: string; teamSize: string }) =>
            planArena({ ...typed, festival, arena, was: now })
          }
          onDone={() => {
            close()
            say({ message: 'Saved' })
          }}
          actions={
            <>
              <Button variant="secondary" onClick={close}>
                Cancel
              </Button>
              <SubmitButton>Save</SubmitButton>
            </>
          }
        >
          <Select
            label="Event"
            name="event"
            options={options}
            placeholder={`No ${name} this time`}
            defaultValue={now?.event ?? ''}
            hint={
              options.length > 0
                ? `Only events of the kind ${name} are here. You make them in Events.`
                : `There is no event of the kind ${name} yet. Make it in Events first.`
            }
          />
          <Field
            label="People in a team, at most"
            name="teamSize"
            type="number"
            inputMode="numeric"
            min={1}
            max={10}
            defaultValue={now?.teamSize ?? 4}
            required
          />
          {now && (
            <Alert title="Teams stay with their event">
              When you choose another event, the teams, points and challenges of the old one do not
              move with it.
            </Alert>
          )}
        </Form>
      </Dialog>
    </>
  )
}
