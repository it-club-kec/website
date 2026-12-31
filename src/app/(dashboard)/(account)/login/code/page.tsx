import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { AccountPage } from '@/features/account/account-page'
import { AppSetUp } from '@/features/account/app-set-up'
import { CodeForm } from '@/features/account/code-form'
import { LogOutButton } from '@/features/account/log-out-button'
import { helperOf } from '@/lib/auth/rights'
import { dashboardPath } from '@/lib/auth/dashboard-path'
import { currentAccount } from '@/lib/auth/staff'

export const metadata: Metadata = { title: 'Second step' }
export const instant = false

export default async function SecondStepPage({ searchParams }: PageProps<'/login/code'>) {
  const next = dashboardPath((await searchParams).next)
  const account = await currentAccount()
  if (!account) redirect('/login')
  if (account.status !== 'active') redirect('/login/waiting')
  if (account.secondStep) redirect(next)
  return account.hasApp ? (
    <AccountPage
      title="Enter your code"
      text="Open the authenticator app on your phone and type the code for KEC IT Club."
      pose="hello"
      says="One more step."
    >
      <CodeForm next={next} />
      <p className="text-muted">
        Lost your phone? Ask {helperOf(account.role)} to reset this step for you.
      </p>
      <LogOutButton me={account.userId} />
    </AccountPage>
  ) : (
    <AccountPage
      title="Set up the second step"
      text="The dashboard holds names and emails of students, and a password can be stolen. So we also ask for a code from your phone."
      pose="hello"
      says="This takes two minutes, once."
    >
      <AppSetUp next={next} />
      <LogOutButton me={account.userId} />
    </AccountPage>
  )
}
