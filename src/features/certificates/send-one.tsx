'use client'

import { Field } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import { onlyAdmins } from './group'
import { sendAgain } from './send-actions'

export function SendOne({
  id,
  version,
  email,
  canChange,
}: {
  id: number
  version: number
  email: string
  canChange: boolean
}) {
  const say = useToast()
  return (
    <Form
      action={({ email: to }: { email: string }) => sendAgain({ id, version, email: to })}
      onDone={() => say({ message: 'On its way' })}
      className="gap-4"
    >
      <Field
        label="Email"
        name="email"
        type="email"
        defaultValue={email}
        hint={canChange ? 'The link in the older email stops working.' : onlyAdmins}
        readOnly={!canChange}
        maxLength={254}
        required
      />
      <SubmitButton size="md" className="justify-self-start">
        Send again
      </SubmitButton>
    </Form>
  )
}
