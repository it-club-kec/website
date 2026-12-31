'use client'

import type { ComponentProps } from 'react'
import { Alert } from '@/components/alert'
import { Button } from '@/components/button'
import { useToast } from '@/components/toast'
import type { ActionResult } from '@/lib/action-result'
import { amount } from '@/lib/time'
import { useAction } from '@/lib/use-action'
import { cancelCertificate, markSent, sendAll, stopAll } from './send-actions'
import { useState } from 'react'
import { Dialog } from '@/components/dialog'

function Do<Data>({
  action,
  onDone,
  ...rest
}: { action: () => Promise<ActionResult<Data>>; onDone: (data: Data) => void } & Omit<
  ComponentProps<typeof Button>,
  'action' | 'onClick'
>) {
  const { run, pending, message } = useAction(action, onDone)
  return (
    <div className="grid justify-items-start gap-3">
      <Button size="md" loading={pending} onClick={() => run()} {...rest} />
      {message && <Alert tone="danger" title={message} live />}
    </div>
  )
}

export function SendAll({ group, people }: { group: number; people: number }) {
  const say = useToast()
  return (
    <Do
      action={() => sendAll({ group })}
      onDone={({ amount: sent }) => say({ message: `${amount(sent, 'email')} on the way` })}
    >
      Send {people === 1 ? 'it' : `all ${people}`} by email
    </Do>
  )
}

export function StopAll({ group }: { group: number }) {
  const say = useToast()
  return (
    <Do
      variant="ghost"
      action={() => stopAll({ group })}
      onDone={({ amount: held }) => say({ message: `${amount(held, 'email')} stopped` })}
    >
      Stop the emails
    </Do>
  )
}

export function MarkSent({
  id,
  version,
  name,
  onDone,
}: {
  id: number
  version: number
  name: string
  onDone?: () => void
}) {
  const say = useToast()
  return (
    <Do
      variant="ghost"
      action={() => markSent({ id, version })}
      onDone={() => {
        say({ message: `Saved: ${name} has it` })
        onDone?.()
      }}
    >
      I sent it<span className="sr-only"> to {name}</span>
    </Do>
  )
}

export function CancelCertificate({ id, number }: { id: number; number: string }) {
  const [isOpen, setIsOpen] = useState(false)
  const say = useToast()
  const { run, pending, message } = useAction(cancelCertificate, () => {
    setIsOpen(false)
    say({ message: 'Cancelled' })
  })
  return (
    <>
      <Button
        size="md"
        variant="danger"
        className="justify-self-start"
        onClick={() => setIsOpen(true)}
      >
        Cancel certificate
      </Button>
      <Dialog
        open={isOpen}
        onClose={() => setIsOpen(false)}
        title={`Cancel ${number}?`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setIsOpen(false)}>
              Keep it
            </Button>
            <Button variant="danger" loading={pending} onClick={() => run({ id })}>
              Cancel certificate
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          <p className="text-muted">
            The website will say that it is not valid, and the PDF is deleted. You cannot undo this.
          </p>
          {message && <Alert tone="danger" title={message} live />}
        </div>
      </Dialog>
    </>
  )
}
