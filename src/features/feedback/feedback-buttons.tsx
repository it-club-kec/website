'use client'

import { useState } from 'react'
import { Alert } from '@/components/alert'
import { Button } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { useToast } from '@/components/toast'
import { saveFile } from '@/lib/save-file'
import { amount } from '@/lib/time'
import { useAction } from '@/lib/use-action'
import { askPeople, downloadFeedback } from './staff-actions'

export function DownloadAnswers({ event }: { event: number }) {
  const say = useToast()
  const { run, pending } = useAction(
    downloadFeedback,
    ({ name, text }) => {
      saveFile(name, text)
      say({ message: 'Answers downloaded' })
    },
    ({ message }) => say({ message }),
  )
  return (
    <Button variant="secondary" size="md" loading={pending} onClick={() => run({ event })}>
      Download
    </Button>
  )
}

/** Asking twice is safe: the database makes one email for each person. */
export function AskPeople({ event, came, asked }: { event: number; came: number; asked: boolean }) {
  const say = useToast()
  const [open, setOpen] = useState(false)
  const { run, pending, message } = useAction(askPeople, ({ people }) => {
    setOpen(false)
    say({
      message:
        people > 0
          ? `${amount(people, 'email is', 'emails are')} on the way`
          : 'Everybody who came was asked already',
    })
  })
  return (
    <>
      <Button
        variant={asked ? 'secondary' : undefined}
        size="md"
        onClick={() => setOpen(true)}
        className="justify-self-start"
      >
        {asked ? 'Ask people who were added' : 'Ask how it was'}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Ask how it was?"
        actions={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Not now
            </Button>
            <Button loading={pending} onClick={() => run({ event })}>
              Send the email
            </Button>
          </>
        }
      >
        <p className="text-muted">
          {asked
            ? 'Only people who were checked in after the first email get one now.'
            : `${amount(came, 'person who came gets', 'people who came get')} one email with a link to the questions. The questions cannot change after the first answer.`}
        </p>
        {message && <Alert tone="danger" title={message} live />}
      </Dialog>
    </>
  )
}
