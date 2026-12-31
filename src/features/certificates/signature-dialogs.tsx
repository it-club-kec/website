'use client'

import { useState, type ReactNode } from 'react'
import { Alert } from '@/components/alert'
import { Button } from '@/components/button'
import { Checkbox } from '@/components/choice'
import { Dialog } from '@/components/dialog'
import { Field } from '@/components/field'
import { FileUpload } from '@/components/file-upload'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import { PasswordField } from '@/features/account/password-field'
import { shrink } from '@/features/media/shrink'
import type { ActionResult } from '@/lib/action-result'
import { useAction } from '@/lib/use-action'
import { addSigner, newPicture, removeSigner } from './signature-actions'

type Values = { agreed: boolean; password: string }

/** The picture goes to the server once and never comes back. */
function PictureForm<More extends object>({
  title,
  button,
  look,
  send,
  children,
}: {
  title: string
  button: string
  look: 'primary' | 'secondary'
  send: (
    values: More & { file: File; agreed: true; password: string },
  ) => Promise<ActionResult<void>>
  children?: ReactNode
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const say = useToast()
  const close = () => {
    setIsOpen(false)
    setFile(null)
  }
  async function submit(values: Values & More): Promise<ActionResult<void>> {
    const wrong = (words: string): ActionResult<void> => ({
      ok: false,
      problem: 'invalid',
      message: words,
      fields: { file: words },
    })
    if (!file) return wrong('Choose a picture of the signature.')
    const small = await shrink(file, { widest: 1200, tallest: 1200 })
    if (!small) return wrong('We cannot open this picture. Use another one.')
    return send({ ...values, file: small, agreed: true })
  }
  return (
    <>
      <Button size="md" variant={look} onClick={() => setIsOpen(true)}>
        {button}
      </Button>
      <Dialog open={isOpen} onClose={close} title={title}>
        <Form
          key={String(isOpen)}
          action={submit}
          onDone={() => {
            close()
            say({ message: 'Saved and hidden' })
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
          {children}
          <FileUpload
            label="Picture of the signature"
            name="file"
            accept="image/jpeg,image/png,image/webp"
            hint="Dark pen on white paper. JPEG, PNG or WebP."
            onFile={setFile}
          />
          <Checkbox
            name="agreed"
            label="This person said yes in writing"
            hint="They can take it back at any time. Then you remove it here."
            required
          />
          <PasswordField
            label="Your password"
            name="password"
            autoComplete="current-password"
            required
          />
        </Form>
      </Dialog>
    </>
  )
}

export function AddSignature() {
  return (
    <PictureForm<{ name: string; title: string }>
      title="Add a signature"
      button="Add a signature"
      look="primary"
      send={addSigner}
    >
      <Field label="Name" name="name" maxLength={60} required />
      <Field
        label="What they do"
        name="title"
        maxLength={60}
        hint="It stands under the name, such as President, KEC IT Club."
        required
      />
    </PictureForm>
  )
}

export function SignatureButtons({ id, name }: { id: number; name: string }) {
  const [isOpen, setIsOpen] = useState(false)
  const say = useToast()
  const { run, pending, message } = useAction(removeSigner, () => {
    setIsOpen(false)
    say({ message: 'Removed' })
  })
  return (
    <div className="flex flex-wrap gap-2">
      <PictureForm
        title={`New signature of ${name}`}
        button="Replace"
        look="secondary"
        send={(values) => newPicture({ id, ...values })}
      />
      <Button size="md" variant="ghost" onClick={() => setIsOpen(true)}>
        Remove<span className="sr-only"> the signature of {name}</span>
      </Button>
      <Dialog
        open={isOpen}
        onClose={() => setIsOpen(false)}
        title={`Remove the signature of ${name}?`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setIsOpen(false)}>
              Keep it
            </Button>
            <Button variant="danger" loading={pending} onClick={() => run({ id })}>
              Remove
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          <p className="text-muted">
            The picture is deleted, and no new certificate can use it. Certificates that are out
            stay as they are.
          </p>
          {message && <Alert tone="danger" title={message} live />}
        </div>
      </Dialog>
    </div>
  )
}
