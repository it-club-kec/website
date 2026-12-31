'use client'

import { useState } from 'react'
import { Button } from '@/components/button'
import { Checkbox } from '@/components/choice'
import { Dialog } from '@/components/dialog'
import { Field } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import { PasswordField } from '@/features/account/password-field'
import { saveFile } from '@/lib/save-file'
import { addPerson, downloadList } from './actions'
import { PersonFields } from './person-fields'

const answers = {
  added: 'Added to the list',
  filled: 'They were on the list already. We added what was missing.',
  same: 'They were on the list already',
}

/** Adding one person by hand and taking the whole list along, each in a dialog. */
export function ListButtons({ canDownload }: { canDownload: boolean }) {
  const say = useToast()
  const [open, setOpen] = useState<'add' | 'download' | null>(null)
  // A new form each time, so no name or password of before stands in it.
  const [round, setRound] = useState(0)
  const start = (dialog: 'add' | 'download') => () => {
    setRound(round + 1)
    setOpen(dialog)
  }
  const close = () => setOpen(null)
  const cancel = (
    <Button variant="secondary" onClick={close}>
      Cancel
    </Button>
  )
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="ghost" size="md" onClick={start('add')}>
        Add a person
      </Button>
      {canDownload && (
        <Button variant="ghost" size="md" onClick={start('download')}>
          Download
        </Button>
      )}
      <Dialog open={open === 'add'} onClose={close} title="Add a person">
        <Form
          key={round}
          action={addPerson}
          onDone={({ result }) => {
            close()
            say({ message: answers[result] })
          }}
          actions={
            <>
              {cancel}
              <SubmitButton>Add</SubmitButton>
            </>
          }
        >
          <Field label="Name" name="name" maxLength={80} autoComplete="off" required />
          <Field
            label="Email"
            name="email"
            type="email"
            maxLength={254}
            autoComplete="off"
            required
          />
          <PersonFields />
          <Checkbox name="agreed" label="This person agreed to hear from the club" required />
        </Form>
      </Dialog>
      <Dialog open={open === 'download'} onClose={close} title="Download the list">
        <Form
          key={round}
          action={downloadList}
          onDone={({ name, text }) => {
            close()
            saveFile(name, text)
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
            The file holds names, emails and phone numbers. Do not share it, and delete it when you
            are done. The Activity page shows who downloaded it.
          </p>
          <PasswordField
            label="Your own password"
            name="password"
            autoComplete="current-password"
            required
          />
        </Form>
      </Dialog>
    </div>
  )
}
