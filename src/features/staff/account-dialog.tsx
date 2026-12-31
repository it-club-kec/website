'use client'

import { useState } from 'react'
import { Alert } from '@/components/alert'
import { Button } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import { PasswordField } from '@/features/account/password-field'
import { mustHaveApp, roleRights, type Right } from '@/lib/auth/rights'
import { resetSecondStep, setAccount } from './actions'
import type { StaffPerson } from './people'
import { choiceOf, placeOf, RoleChoice, type Place, type Viewer } from './role-choice'

const steps = {
  approve: {
    title: (name: string) => `Approve ${name}?`,
    text: 'They can use the dashboard at once, and we tell them by email.',
    button: 'Approve',
    done: 'Person approved',
  },
  decline: {
    title: (name: string) => `Decline ${name}?`,
    text: 'They cannot use the dashboard, and we tell them by email. You can still let them in later.',
    button: 'Decline',
    done: 'Person declined',
  },
  role: {
    title: (name: string) => `Save role and rights of ${name}?`,
    text: 'A change logs them out everywhere. It counts from the next login.',
    button: 'Save',
    done: 'Role and rights saved',
  },
  off: {
    title: (name: string) => `Switch off ${name}?`,
    text: 'They are logged out everywhere and cannot come back in. Nothing they made is deleted.',
    button: 'Switch off',
    done: 'Account switched off',
  },
  on: {
    title: (name: string) => `Switch on ${name}?`,
    text: 'They can log in again.',
    button: 'Switch on',
    done: 'Account switched on',
  },
  reset: {
    title: (name: string) => `Reset the second step of ${name}?`,
    text: 'For a lost phone. Make sure first that it is really them who asks, best face to face. They are logged out everywhere and can set up a new app.',
    button: 'Reset second step',
    done: 'Second step reset',
  },
}
export type Step = keyof typeof steps

/** Every change to an account goes through here, because every one needs the password again. */
export function AccountDialog({
  step,
  person,
  viewer,
  chosen,
  open,
  onClose,
}: {
  step: Step
  person: StaffPerson
  viewer: Viewer
  /** What was chosen on the page of this person. */
  chosen?: Place & { rights: readonly Right[] }
  open: boolean
  onClose: () => void
}) {
  const say = useToast()
  const { title, text, button, done } = steps[step]
  const { userId, role, askedFor } = person
  const isOff = step === 'off' || step === 'decline'
  // Somebody who was declined has none yet. Everybody else comes back with the role and rights from before.
  const needsRole = step === 'approve' || (step === 'on' && !role)

  const [choice, setChoice] = useState(
    askedFor === 'maintainer' ? 'maintainer' : 'community_writer',
  )
  const newRole = placeOf(choice).role

  const known = { role, rights: [...person.rights] }
  const send = ({ password, role: picked }: { password: string; role?: string }) => {
    if (step === 'reset') return resetSecondStep({ userId, password })
    if (isOff) return setAccount({ userId, password, role, known, status: 'disabled' })
    const place = placeOf(picked ?? choiceOf(person))
    const given = step === 'role' && chosen ? { ...chosen, rights: [...chosen.rights] } : place
    return setAccount({ userId, password, known, status: 'active', ...given })
  }

  return (
    <Dialog open={open} onClose={onClose} title={title(person.name)}>
      <Form
        action={send}
        onDone={() => {
          onClose()
          say({ message: done })
        }}
        actions={
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <SubmitButton variant={isOff ? 'danger' : 'primary'}>{button}</SubmitButton>
          </>
        }
      >
        <p className="text-muted">{text}</p>
        {needsRole && <RoleChoice viewer={viewer} isNew value={choice} onChange={setChoice} />}
        {needsRole && !person.hasApp && mustHaveApp(newRole, roleRights[newRole]) && (
          <Alert tone="warning" title={`${person.name} has no authenticator app yet`} live>
            This role shows personal data. Let them in as a writer, ask them to set the app up in
            their Settings, and give this role after that.
          </Alert>
        )}
        <PasswordField
          label="Your own password"
          name="password"
          hint="So nobody else can do this on your computer."
          autoComplete="current-password"
          required
        />
      </Form>
    </Dialog>
  )
}
