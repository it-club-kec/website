'use client'

import { Button } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { Field } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import { PasswordField } from '@/features/account/password-field'
import { useState } from 'react'
import { addPerson, downloadPeople } from './staff-actions'

function save({ name, text }: { name: string; text: string }) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  Object.assign(document.createElement('a'), { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** The two buttons at the top of a list of people, each with its dialog. */
export function PeopleButtons({
  event,
  canAdd = false,
  canDownload,
}: {
  event: number
  canAdd?: boolean
  canDownload: boolean
}) {
  const say = useToast()
  const [open, setOpen] = useState<'download' | 'add' | null>(null)
  // A new form each time, so no name or password of before stands in it.
  const [round, setRound] = useState(0)
  const start = (dialog: 'download' | 'add') => () => {
    setRound((now) => now + 1)
    setOpen(dialog)
  }
  const close = () => setOpen(null)
  const cancel = (
    <Button variant="secondary" onClick={close}>
      Cancel
    </Button>
  )
  return (
    <>
      {canDownload && (
        <Button variant="secondary" size="md" onClick={start('download')}>
          Download list
        </Button>
      )}
      {canAdd && (
        <Button size="md" onClick={start('add')}>
          Add a person
        </Button>
      )}
      <Dialog open={open === 'download'} onClose={close} title="Download the list">
        <Form
          key={round}
          action={downloadPeople}
          extra={{ event }}
          onDone={(file) => {
            close()
            save(file)
            say({ message: 'The list is in your downloads' })
          }}
          actions={
            <>
              {cancel}
              <SubmitButton>Download</SubmitButton>
            </>
          }
        >
          <p className="text-muted">
            The file holds names and emails. Do not share it, and delete it when you are done. The
            Activity page shows who downloaded it.
          </p>
          <PasswordField
            label="Your own password"
            name="password"
            autoComplete="current-password"
            required
          />
        </Form>
      </Dialog>
      <Dialog open={open === 'add'} onClose={close} title="Add a person">
        <Form
          key={round}
          action={addPerson}
          requestId
          extra={{ event }}
          onDone={() => {
            close()
            say({ message: 'Added to the list' })
          }}
          actions={
            <>
              {cancel}
              <SubmitButton>Add</SubmitButton>
            </>
          }
        >
          <p className="text-muted">
            They get a seat, also when sign-up is closed. Before the event they also get the email
            that their seat is saved.
          </p>
          <Field label="Name" name="name" maxLength={80} autoComplete="off" required />
          <Field
            label="Email"
            name="email"
            type="email"
            maxLength={254}
            autoComplete="off"
            required
          />
        </Form>
      </Dialog>
    </>
  )
}
