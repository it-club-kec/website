import type { Metadata } from 'next'
import { Form } from '@/components/form'
import { AccountPage } from '@/features/account/account-page'
import { chooseNewPassword } from '@/features/account/actions'
import { CodeField } from '@/features/account/code-form'
import { cameByEmail } from '@/features/account/login-server'
import { PasswordField } from '@/features/account/password-field'
import { ResetLink } from '@/features/account/reset-link'
import { currentAccount } from '@/lib/auth/staff'

export const metadata: Metadata = { title: 'Choose a new password', referrer: 'no-referrer' }
export const instant = false

export default async function ResetPasswordPage() {
  const account = await currentAccount()
  if (!account || !(await cameByEmail())) return <ResetLink />
  return (
    <ResetLink>
      <AccountPage
        title="Choose a new password"
        text={
          <>
            For the account <span className="text-default wrap-anywhere">{account.email}</span>
          </>
        }
        pose="thinking"
        says="Longer is safer than complicated."
      >
        <Form action={chooseNewPassword} submit="Save the password" submitIcon="arrow-forward">
          <PasswordField
            label="New password"
            name="password"
            autoComplete="new-password"
            placeholder="At least 12 characters"
            hint="We log you out on your other devices."
            minLength={12}
            required
          />
          {account.hasApp && !account.secondStep && <CodeField />}
        </Form>
      </AccountPage>
    </ResetLink>
  )
}
