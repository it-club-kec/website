'use client'

import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { Field } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import { useAction } from '@/lib/use-action'
import { createAlbum, restoreAlbum } from './actions'

export function NewAlbum() {
  const router = useRouter()
  const [isOpen, setIsOpen] = useState(false)
  const close = () => setIsOpen(false)
  return (
    <>
      <Button size="md" onClick={() => setIsOpen(true)}>
        New album
      </Button>
      <Dialog open={isOpen} onClose={close} title="New album">
        <Form
          action={(values: { title: string; heldOn: string }) => createAlbum(values)}
          onDone={({ id }) => router.push(`/dashboard/albums/${id}` as Route)}
          actions={
            <>
              <Button variant="secondary" onClick={close}>
                Cancel
              </Button>
              <SubmitButton>Make the album</SubmitButton>
            </>
          }
        >
          <p className="text-muted">
            This is for photos without an event. An event has its own page for photos.
          </p>
          <Field label="Name" name="title" maxLength={120} required />
          <Field label="Day" name="heldOn" type="date" required />
        </Form>
      </Dialog>
    </>
  )
}

export function RestoreAlbum({ id, title }: { id: number; title: string }) {
  const say = useToast()
  const { run, pending } = useAction(
    restoreAlbum,
    () => say({ message: 'The album is back as a draft' }),
    ({ message }) => say({ message }),
  )
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={pending}
      aria-label={`Bring back ${title}`}
      onClick={() => run({ id })}
    >
      Bring back
    </Button>
  )
}
