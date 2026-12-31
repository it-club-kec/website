'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/button'
import { Checkbox } from '@/components/choice'
import { Dialog } from '@/components/dialog'
import { Field } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import { changePerson, deletePerson } from './actions'
import { focusTitle } from './focus-title'
import { PersonFields } from './person-fields'

type Person = {
  id: number
  version: number
  name: string
  phone: string
  college: string
  class: string
  interests: string[]
}

export function PersonForm({ person }: { person: Person }) {
  const say = useToast()
  const router = useRouter()
  const [isAsking, setIsAsking] = useState(false)
  const { id, version } = person
  // A new version makes the form new, with what was really saved. The button that had the focus is gone then.
  const box = useRef<HTMLDivElement>(null)
  const shown = useRef(version)
  useEffect(() => {
    if (shown.current === version) return
    shown.current = version
    focusTitle(box.current)
  }, [version])
  return (
    <div ref={box} className="contents">
      <Form
        key={version}
        action={changePerson}
        extra={{ id, version }}
        onDone={() => say({ message: 'Saved' })}
        actions={
          <>
            <Button variant="danger" onClick={() => setIsAsking(true)}>
              Delete
            </Button>
            <SubmitButton>Save</SubmitButton>
          </>
        }
      >
        <Field
          label="Name"
          name="name"
          defaultValue={person.name}
          maxLength={80}
          autoComplete="off"
          required
        />
        <PersonFields person={person} />
      </Form>
      <Dialog open={isAsking} onClose={() => setIsAsking(false)} title={`Delete ${person.name}?`}>
        <Form
          action={deletePerson}
          extra={{ id }}
          onDone={() => {
            say({ message: 'Deleted' })
            router.push('/dashboard/contacts')
          }}
          actions={
            <>
              <Button variant="secondary" onClick={() => setIsAsking(false)}>
                Cancel
              </Button>
              <SubmitButton variant="danger">Delete</SubmitButton>
            </>
          }
        >
          <p className="text-muted">
            Everything on this list about this person goes. Sign-ups for events stay. You cannot
            undo this.
          </p>
          <Checkbox
            name="keepOut"
            label="They asked for it"
            hint="Then no import can bring them back, only they themselves."
          />
        </Form>
      </Dialog>
    </div>
  )
}
