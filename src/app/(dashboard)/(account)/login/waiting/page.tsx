import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { ButtonLink } from '@/components/button'
import { pages } from '@/components/layout/nav'
import { AccountPage } from '@/features/account/account-page'
import { LogOutButton } from '@/features/account/log-out-button'
import { currentAccount } from '@/lib/auth/staff'

export const metadata: Metadata = { title: 'Your account' }
export const instant = false

export default async function WaitingPage() {
  const account = await currentAccount()
  if (!account) redirect('/login')
  if (account.status === 'active') redirect('/dashboard')
  return account.status === 'pending' ? (
    <AccountPage
      title="Waiting for approval"
      text="Your email is confirmed. An admin now looks at your request. We will email you the answer."
      pose="thinking"
      says="Almost there."
    >
      <div className="flex flex-wrap gap-4">
        <ButtonLink href="/">Go to the website</ButtonLink>
        <LogOutButton me={account.userId} />
      </div>
    </AccountPage>
  ) : (
    <AccountPage
      title="Account switched off"
      text="This account cannot open the dashboard. If you think this is a mistake, write to us."
      pose="locked"
      wide
      says="The door is closed for now."
    >
      <div className="flex flex-wrap gap-4">
        <ButtonLink href={pages.contact.href}>Write to us</ButtonLink>
        <LogOutButton me={account.userId} />
      </div>
    </AccountPage>
  )
}
