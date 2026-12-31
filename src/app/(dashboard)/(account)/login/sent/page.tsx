import type { Metadata } from 'next'
import { ButtonLink } from '@/components/button'
import { AccountPage } from '@/features/account/account-page'

export const metadata: Metadata = { title: 'Check your email' }

/** The same page for every email, known or not. */
export default function SentPage() {
  return (
    <AccountPage
      icon="check-circle"
      title="Check your email"
      text="If the address is right, you will find a message from us in a minute."
      pose="send"
      wide
      says="Nice. One step done."
    >
      <ButtonLink href="/login" iconAfter="arrow-forward" className="justify-self-start">
        Back to log in
      </ButtonLink>
    </AccountPage>
  )
}
