'use client'

import { useState } from 'react'
import { Button } from '@/components/button'
import { Field } from '@/components/field'
import { Form } from '@/components/form'
import { useToast } from '@/components/toast'
import { PasswordField } from '@/features/account/password-field'
import { invitePerson } from './actions'
import { placeOf, RoleChoice, type Viewer } from './role-choice'

const place = 'invite'

type Values = { email: string; name: string; password: string; role: string }
const send = ({ role, ...values }: Values) => invitePerson({ ...values, ...placeOf(role) })

export function InviteButton() {
  const goThere = () => {
    const form = document.getElementById(place)
    form?.scrollIntoView()
    form?.querySelector('input')?.focus({ preventScroll: true })
  }
  return (
    <Button size="md" onClick={goThere}>
      Invite a person
    </Button>
  )
}

export function InviteForm({ viewer }: { viewer: Viewer }) {
  const say = useToast()
  const [round, setRound] = useState(0)
  const done = () => {
    setRound(round + 1)
    say({ message: 'Invite sent' })
  }
  return (
    <div id={place} className="scroll-mt-20">
      <Form key={round} action={send} onDone={done} submit="Send invite" submitIcon="arrow-forward">
        <Field label="Name" name="name" placeholder="First and last name" maxLength={80} required />
        <Field
          label="College email"
          name="email"
          type="email"
          placeholder="name@college.edu"
          hint="They choose a password with the link in the email."
          required
        />
        <RoleChoice viewer={viewer} isNew defaultValue="community_writer" />
        <PasswordField
          label="Your own password"
          name="password"
          hint="So nobody else can do this on your computer."
          autoComplete="current-password"
          required
        />
      </Form>
    </div>
  )
}
