'use client'

import type { ReactNode } from 'react'
import { ButtonLink } from '@/components/button'
import { Form } from '@/components/form'
import { HumanCheck } from '@/components/human-check'
import { AccountPage } from './account-page'
import { openEmailLink } from './actions'
import { OldLink, useEmailLink } from './email-link'

/** `children` is the form for the new password. It comes when the link was opened and is gone from the address. */
export function ResetLink({ children }: { children?: ReactNode }) {
  const link = useEmailLink()
  if (!link) return null
  const isInvite = link.type === 'invite'
  if (link.token && (isInvite || link.type === 'recovery')) {
    return (
      <AccountPage
        title={isInvite ? 'Welcome to the team' : 'Choose a new password'}
        text={
          isInvite
            ? 'You were invited to help with the website. Go on and choose a password.'
            : 'Go on to choose a new password. We then log you out on your other devices.'
        }
        pose={isInvite ? 'happy' : 'thinking'}
        says={isInvite ? 'Good to have you here.' : 'It happens to everyone.'}
      >
        <Form
          action={openEmailLink}
          extra={{ type: isInvite ? 'invite' : 'recovery', token: link.token }}
          submit="Go on"
          submitIcon="arrow-forward"
        >
          <HumanCheck />
        </Form>
      </AccountPage>
    )
  }
  return (
    children ?? (
      <OldLink text="Ask for a new one and use it within 30 minutes. For an old invite, ask an admin.">
        <ButtonLink href="/forgot-password">Send a new link</ButtonLink>
        <ButtonLink href="/login" variant="secondary">
          Log in
        </ButtonLink>
      </OldLink>
    )
  )
}
