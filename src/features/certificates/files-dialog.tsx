'use client'

import { useState } from 'react'
import { Button } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { Form, SubmitButton } from '@/components/form'
import { PasswordField } from '@/features/account/password-field'
import { openFiles } from './send-actions'

/** Asks for the password, then the browser starts the download. */
export function DownloadButton({
  group,
  href,
  label,
  title,
  text,
  variant,
}: {
  group: number
  href: string
  label: string
  title: string
  text: string
  variant?: 'primary' | 'secondary'
}) {
  const [isOpen, setIsOpen] = useState(false)
  const close = () => setIsOpen(false)
  return (
    <>
      <Button size="md" variant={variant} onClick={() => setIsOpen(true)}>
        {label}
      </Button>
      <Dialog open={isOpen} onClose={close} title={title}>
        <Form
          key={String(isOpen)}
          action={({ password }: { password: string }) => openFiles({ group, password })}
          onDone={() => {
            close()
            location.assign(href)
          }}
          actions={
            <>
              <Button variant="secondary" onClick={close}>
                Cancel
              </Button>
              <SubmitButton>Download</SubmitButton>
            </>
          }
        >
          <p className="text-muted">{text}</p>
          <Password />
        </Form>
      </Dialog>
    </>
  )
}

const Password = () => (
  <PasswordField
    label="Your password"
    name="password"
    autoComplete="current-password"
    hint="The files hold real signatures. We save who took them and when."
    required
  />
)

/** The same question on a page of its own. */
export function OpenFiles({ group }: { group: number }) {
  return (
    <Form
      action={({ password }: { password: string }) => openFiles({ group, password })}
      submit="Go on"
    >
      <p className="text-muted">You can take the files of this group for 10 minutes.</p>
      <Password />
    </Form>
  )
}
