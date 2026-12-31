import type { Metadata } from 'next'
import { Field, Select } from '@/components/field'
import { Form } from '@/components/form'
import { HumanCheck } from '@/components/human-check'
import { TextLink } from '@/components/link'
import { AccountPage } from '@/features/account/account-page'
import { askForAccess } from '@/features/account/actions'
import { PasswordField } from '@/features/account/password-field'

export const metadata: Metadata = { title: 'Ask for access' }

const work = [
  { value: 'writer', label: 'Write guides and articles' },
  { value: 'maintainer', label: 'Run events and keep scores' },
]

export default function SignUpPage() {
  return (
    <AccountPage
      title="Ask for access"
      text="Use this if you write, plan events or keep scores."
      pose="happy"
      says="An admin checks every new account."
    >
      <Form action={askForAccess} submit="Send request" submitIcon="arrow-forward">
        <Field
          label="Full name"
          name="name"
          autoComplete="name"
          placeholder="As on your college ID"
          required
        />
        <Field
          label="College email"
          name="email"
          type="email"
          autoComplete="username"
          placeholder="name@college.edu"
          required
        />
        <Select label="What will you do?" name="askedFor" options={work} required />
        <PasswordField
          label="Password"
          name="password"
          autoComplete="new-password"
          placeholder="At least 12 characters"
          hint="Longer is safer than complicated."
          minLength={12}
          required
        />
        <HumanCheck />
      </Form>
      <TextLink href="/login" arrow={false} className="justify-self-start">
        Already have an account? Log in
      </TextLink>
    </AccountPage>
  )
}
