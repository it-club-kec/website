'use client'

import { useState } from 'react'
import { Field } from '@/components/field'
import { Form } from '@/components/form'
import { useToast } from '@/components/toast'
import { CodeField } from './code-form'
import { PasswordField } from './password-field'
import { changeName, changePassword } from './settings-actions'

export function NameForm({ name }: { name: string }) {
  const say = useToast()
  return (
    <Form action={changeName} onDone={() => say({ message: 'Name saved' })} submit="Save">
      <Field
        label="Name"
        name="name"
        defaultValue={name}
        autoComplete="name"
        maxLength={80}
        required
      />
    </Form>
  )
}

export function PasswordForm({ hasApp }: { hasApp: boolean }) {
  const say = useToast()
  const [round, setRound] = useState(0)
  const done = () => {
    setRound(round + 1)
    say({ message: 'Password changed' })
  }
  return (
    <Form key={round} action={changePassword} onDone={done} submit="Change password">
      <PasswordField
        label="Current password"
        name="current"
        placeholder="Your password now"
        autoComplete="current-password"
        required
      />
      <PasswordField
        label="New password"
        name="password"
        placeholder="At least 12 characters"
        hint="We log you out on your other devices."
        autoComplete="new-password"
        minLength={12}
        required
      />
      <PasswordField
        label="New password again"
        name="again"
        placeholder="The same once more"
        autoComplete="new-password"
        required
      />
      {hasApp && <CodeField />}
    </Form>
  )
}
