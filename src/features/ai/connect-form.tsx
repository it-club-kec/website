'use client'

import type { Route } from 'next'
import { ButtonLink } from '@/components/button'
import { Checkbox } from '@/components/choice'
import { Form, SubmitButton } from '@/components/form'
import { PasswordField } from '@/features/account/password-field'
import type { Right } from '@/lib/auth/rights'
import { connectTool } from './actions'
import type { Asked } from './schema'

const words: Record<Right, string> = {
  write: 'Guides and articles',
  publish: 'Drafts of others and publishing',
  events: 'Events',
  scores: 'Dristi: teams, challenges and scores',
  pages: 'Team page, pages, links and notices',
  inbox: 'Inbox, only how many',
  certificates: 'Certificates, without names',
  contacts: 'Contact list, only how many',
}

export function ConnectForm({
  asked,
  name,
  rights,
  no,
}: {
  asked: Asked
  name: string
  rights: readonly Right[]
  /** Where "No" goes: back to the tool. */
  no: string
}) {
  return (
    <Form
      action={connectTool}
      extra={{ asked }}
      onDone={({ address }) => location.assign(address)}
      actions={
        <>
          <ButtonLink href={no as Route} variant="secondary">
            No, go back
          </ButtonLink>
          <SubmitButton>Connect {name}</SubmitButton>
        </>
      }
    >
      <fieldset className="min-w-0">
        <legend className="type-label-md">What {name} may help you with</legend>
        <p className="type-body-sm text-muted">
          Tick only what you need now. To change it later, connect again.
        </p>
        {rights.map((right) => (
          <Checkbox key={right} name="rights" value={right} label={words[right]} />
        ))}
      </fieldset>
      <PasswordField
        label="Your password"
        name="password"
        hint="So nobody else can do this on your computer."
        autoComplete="current-password"
        required
      />
    </Form>
  )
}
