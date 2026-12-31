'use client'

import { useState } from 'react'
import { Alert } from '@/components/alert'
import { Button } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { Field, Select, type Option } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import { useAction } from '@/lib/use-action'
import { endOwn, planOwn } from './own-actions'

type Own = { event: number; title: string; teamSize: number; scoring: string; teams: number }

/** Without `now` it adds one of the `options`. */
export function OwnButton({ now, options = [] }: { now?: Own; options?: Option[] }) {
  const [isOpen, setIsOpen] = useState(false)
  const say = useToast()
  const close = () => setIsOpen(false)
  const end = useAction(endOwn, () => {
    close()
    say({ message: 'Single people can sign up again' })
  })
  return (
    <>
      <Button
        variant={now ? 'secondary' : 'primary'}
        size="md"
        onClick={() => setIsOpen(true)}
        aria-label={now ? `Change the teams of ${now.title}` : undefined}
      >
        {now ? 'Change' : 'Add a hackathon'}
      </Button>
      <Dialog open={isOpen} onClose={close} title={now ? now.title : 'Hackathon with teams'}>
        <Form
          action={(typed: { event?: string; teamSize: string; scoring: 'commits' | 'points' }) =>
            planOwn({ ...typed, event: now?.event ?? Number(typed.event) })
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
          {!now && (
            <Select
              label="Event"
              name="event"
              options={options}
              placeholder="Choose a hackathon"
              hint={
                options.length > 0
                  ? 'You make events of the kind Hackathon in Events.'
                  : 'There is no free event of the kind Hackathon. Make it in Events first.'
              }
              required
            />
          )}
          <Select
            label="What counts"
            name="scoring"
            options={[
              { value: 'commits', label: 'Commits on GitHub' },
              { value: 'points', label: 'Points from the judges' },
            ]}
            defaultValue={now?.scoring ?? 'commits'}
            hint="With commits, each team adds its repository with its team code when the hackathon starts."
            required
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
          {now && now.teams === 0 && (
            <div className="grid grid-cols-1 justify-items-start gap-2">
              <Button
                variant="ghost"
                size="md"
                loading={end.pending}
                onClick={() => end.run({ event: now.event })}
              >
                Take no teams for this event
              </Button>
              {end.message && <Alert title={end.message} tone="danger" live />}
            </div>
          )}
        </Form>
      </Dialog>
    </>
  )
}
