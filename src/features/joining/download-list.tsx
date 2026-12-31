'use client'

import { useState } from 'react'
import { Button } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import { PasswordField } from '@/features/account/password-field'
import { saveFile } from '@/lib/save-file'
import { waitingListFile } from './staff-actions'

export function DownloadList() {
  const say = useToast()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="secondary" size="md" onClick={() => setOpen(true)}>
        Download list
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Download the waiting list">
        <Form
          action={waitingListFile}
          onDone={({ name, text }) => {
            saveFile(name, text)
            setOpen(false)
            say({ message: 'List downloaded' })
          }}
          actions={
            <>
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <SubmitButton>Download</SubmitButton>
            </>
          }
        >
          <p className="text-muted">
            The file holds the emails of real people. Delete it when you do not need it any more.
          </p>
          <PasswordField
            label="Your own password"
            name="password"
            hint="So nobody else can do this on your computer."
            autoComplete="current-password"
            required
          />
        </Form>
      </Dialog>
    </>
  )
}
