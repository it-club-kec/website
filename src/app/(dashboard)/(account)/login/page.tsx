import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Checkbox } from '@/components/choice'
import { Field } from '@/components/field'
import { Form } from '@/components/form'
import { HumanCheck } from '@/components/human-check'
import { TextLink } from '@/components/link'
import { AccountPage } from '@/features/account/account-page'
import { logIn } from '@/features/account/actions'
import { PasswordField } from '@/features/account/password-field'
import { ForgetCheckIns } from '@/features/check-in/forget'
import { dashboardPath } from '@/lib/auth/dashboard-path'
import { currentAccount } from '@/lib/auth/staff'

export const metadata: Metadata = { title: 'Log in' }
export const instant = false

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const next = dashboardPath((await searchParams).next)
  if (await currentAccount()) redirect(next)
  return (
    <AccountPage
      title="Log in"
      text="Only for the club team and our writers. You need no account to read, join an event or play."
      pose="hello"
      says="Good to see you again."
    >
      <ForgetCheckIns everything />
      <Form action={logIn} extra={{ next }} submit="Open the dashboard" submitIcon="arrow-forward">
        <Field
          label="College email"
          name="email"
          type="email"
          autoComplete="username"
          placeholder="name@college.edu"
          required
        />
        <PasswordField
          label="Password"
          name="password"
          autoComplete="current-password"
          placeholder="Your password"
          required
        />
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <Checkbox name="stay" label="Keep me logged in" />
          <TextLink href="/forgot-password" arrow={false}>
            Forgot password
          </TextLink>
        </div>
        <HumanCheck />
      </Form>
      <TextLink href="/sign-up" arrow={false} className="justify-self-start">
        No account? Ask for access
      </TextLink>
    </AccountPage>
  )
}
