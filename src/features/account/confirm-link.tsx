'use client'

import { useState } from 'react'
import { ButtonLink } from '@/components/button'
import { Form } from '@/components/form'
import { HumanCheck } from '@/components/human-check'
import { AccountPage } from './account-page'
import { confirmEmail, openEmailLink } from './actions'
import { OldLink, useEmailLink } from './email-link'
import { PasswordField } from './password-field'

/** Nothing happens before a press, because some mail programs open every link by themselves. */
export function ConfirmLink() {
  const link = useEmailLink()
  const [changed, setChanged] = useState<{ isDone: boolean } | null>(null)
  if (!link) return null

  if (changed) {
    return (
      <AccountPage
        icon="check-circle"
        title={changed.isDone ? 'Email changed' : 'One link to go'}
        text={
          changed.isDone
            ? 'From now on you log in with the new email.'
            : 'We sent a link to your other email too. Open that one as well, then the change is done.'
        }
        pose="happy"
        says={changed.isDone ? 'All done.' : 'Halfway there.'}
      >
        <ButtonLink href="/dashboard" iconAfter="arrow-forward" className="justify-self-start">
          Go to the dashboard
        </ButtonLink>
      </AccountPage>
    )
  }
  if (link.type === 'signup' && link.token) {
    return (
      <AccountPage
        title="Confirm your email"
        text="Type the password for your new account. Then an admin looks at your request."
        pose="happy"
        says="Good that you are here."
      >
        <Form
          action={confirmEmail}
          extra={{ token: link.token }}
          submit="Confirm my email"
          submitIcon="arrow-forward"
        >
          <PasswordField
            label="Password"
            name="password"
            autoComplete="new-password"
            placeholder="At least 12 characters"
            hint="The one you chose, or a new one."
            minLength={12}
            required
          />
          <HumanCheck />
        </Form>
      </AccountPage>
    )
  }
  if (link.type === 'email_change' && link.token) {
    return (
      <AccountPage
        title="Change your email"
        text="Confirm that your account may use the new email. You log in with it from then on."
        pose="happy"
        says="New address, same yak."
      >
        <Form
          action={openEmailLink}
          extra={{ type: 'email_change', token: link.token }}
          onDone={setChanged}
          submit="Confirm the change"
          submitIcon="arrow-forward"
        >
          <HumanCheck />
        </Form>
      </AccountPage>
    )
  }
  return (
    <OldLink text="Open the link from our newest email, or ask for access again.">
      <ButtonLink href="/sign-up">Ask for access</ButtonLink>
      <ButtonLink href="/login" variant="secondary">
        Log in
      </ButtonLink>
    </OldLink>
  )
}
