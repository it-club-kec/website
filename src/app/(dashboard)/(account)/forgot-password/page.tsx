import type { Metadata } from 'next'
import { Field } from '@/components/field'
import { Form } from '@/components/form'
import { HumanCheck } from '@/components/human-check'
import { TextLink } from '@/components/link'
import { AccountPage } from '@/features/account/account-page'
import { sendResetLink } from '@/features/account/actions'

export const metadata: Metadata = { title: 'Reset your password' }

export default function ForgotPasswordPage() {
  return (
    <AccountPage
      title="Reset your password"
      text="We send a link that works for 30 minutes."
      pose="thinking"
      says="It happens to everyone."
    >
      <Form action={sendResetLink} submit="Send the link" submitIcon="arrow-forward">
        <Field
          label="College email"
          name="email"
          type="email"
          autoComplete="username"
          placeholder="name@college.edu"
          required
        />
        <HumanCheck />
      </Form>
      <TextLink href="/login" arrow={false} className="justify-self-start">
        Back to log in
      </TextLink>
    </AccountPage>
  )
}
