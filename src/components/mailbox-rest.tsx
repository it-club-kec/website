'use client'

import { useState } from 'react'
import type { ActionResult } from '@/lib/action-result'
import type { MailboxName } from '@/lib/email/mailbox'
import { amount } from '@/lib/time'
import { useAction } from '@/lib/use-action'
import { Alert } from './alert'
import { Button } from './button'
import { Dialog } from './dialog'
import { useToast } from './toast'

/** Our email service is full for today. The club's own mailbox is a second way, but only after a yes. */
export function MailboxRest({
  id,
  program,
  waiting,
  room,
  send,
  isShort = false,
}: {
  id: number
  program: MailboxName
  waiting: number
  room: number
  send: (values: { id: number }) => Promise<ActionResult<{ emails: number }>>
  /** The page says already how many wait and until when. */
  isShort?: boolean
}) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const say = useToast()
  const { run, pending, message } = useAction(send, ({ emails }) => {
    close()
    say({
      message:
        emails > 0
          ? `${amount(emails, 'email goes', 'emails go')} out with ${program} now`
          : 'Nothing is waiting any more',
    })
  })
  const now = Math.min(waiting, room)
  return (
    <>
      {!isShort && (
        <p>
          {amount(waiting, 'email waits', 'emails wait')} because today’s limit is reached. Those
          that are still useful go out tomorrow.
        </p>
      )}
      {room > 0 ? (
        <Button
          variant="secondary"
          size="md"
          onClick={() => setOpen(true)}
          className="justify-self-start"
        >
          {isShort ? `Send ${now} with ${program}` : `Send the rest with ${program}`}
        </Button>
      ) : (
        <p className="text-muted">{program} has reached its limit for today too.</p>
      )}
      <Dialog
        open={open}
        onClose={close}
        title={`Send ${amount(now, 'email', 'emails')} with ${program}?`}
        actions={
          <>
            <Button variant="secondary" onClick={close}>
              Not now
            </Button>
            <Button loading={pending} onClick={() => run({ id })}>
              Send with {program}
            </Button>
          </>
        }
      >
        <p className="text-muted">
          They come from the {program} address of the club.
          {now < waiting &&
            ` The other ${waiting - now} ${isShort ? 'go out later' : 'wait for tomorrow'}.`}
        </p>
        {message && <Alert tone="danger" title={message} live />}
      </Dialog>
    </>
  )
}
