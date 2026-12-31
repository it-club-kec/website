'use client'

import { useState, type ReactNode } from 'react'
import { Alert } from '@/components/alert'
import { Button } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { useToast } from '@/components/toast'
import { amount } from '@/lib/time'
import { useAction } from '@/lib/use-action'
import { tellChange } from './actions'

/** Nobody gets an email about a new time or place without a yes. */
export function TellPeople({
  id,
  open,
  onClose,
  children,
}: {
  id: number
  open: boolean
  onClose: () => void
  /** Who gets the email, and why. */
  children: ReactNode
}) {
  const say = useToast()
  const { run, pending, message } = useAction(tellChange, ({ people }) => {
    onClose()
    say({
      message:
        people > 0
          ? `${amount(people, 'email is', 'emails are')} on the way`
          : 'Everybody got this email already',
    })
  })
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Tell people about the change?"
      actions={
        <>
          <Button variant="secondary" onClick={onClose}>
            Not now
          </Button>
          <Button loading={pending} onClick={() => run({ id })}>
            Send the email
          </Button>
        </>
      }
    >
      <div className="grid gap-2 text-muted">{children}</div>
      {message && <Alert tone="danger" title={message} live />}
    </Dialog>
  )
}

/** For later: after "Not now", or when the event was changed while it was a draft. */
export function TellButton({ id, people }: { id: number; people: number }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        variant="secondary"
        size="md"
        onClick={() => setOpen(true)}
        className="justify-self-start"
      >
        Tell people about a change
      </Button>
      <TellPeople id={id} open={open} onClose={() => setOpen(false)}>
        <p>
          {amount(people, 'person gets', 'people get')} an email that the time or the place is new.
          It shows the date, the time and the place as they are now.
        </p>
      </TellPeople>
    </>
  )
}
