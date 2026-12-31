'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Badge } from '@/components/badge'
import { Button } from '@/components/button'
import { Checkbox } from '@/components/choice'
import { Dialog } from '@/components/dialog'
import { Form, SubmitButton } from '@/components/form'
import { PasswordField } from '@/features/account/password-field'
import { amount } from '@/lib/time'
import { oneGroup } from './addresses'
import { Facts } from './facts'
import { approve } from './send-actions'

export type Approval = {
  group: number
  /** The content that this page shows. */
  hash: string
  title: string
  signers: string[]
  people: number
  withEmail: number
  /** When the last email goes out: "today", "tomorrow morning". */
  lastDay: string
}

export function ApproveButton({ approval, disabled }: { approval: Approval; disabled: boolean }) {
  const [isOpen, setIsOpen] = useState(false)
  const [send, setSend] = useState(approval.withEmail > 0)
  const router = useRouter()
  const { group, hash, title, signers, people, withEmail, lastDay } = approval
  const close = () => setIsOpen(false)
  return (
    <>
      <Button disabled={disabled} onClick={() => setIsOpen(true)}>
        Approve and send
      </Button>
      <Dialog open={isOpen} onClose={close} title={`Use ${amount(signers.length, 'signature')}?`}>
        <Form
          key={String(isOpen)}
          action={({ password }: { password: string }) => approve({ group, hash, send, password })}
          onDone={() => router.push(oneGroup(group))}
          actions={
            <>
              <Button variant="secondary" onClick={close}>
                Cancel
              </Button>
              <SubmitButton>{send ? 'Approve and send' : 'Approve'}</SubmitButton>
            </>
          }
        >
          <Badge tone="warning" className="justify-self-start">
            One time
          </Badge>
          <p className="text-muted">
            They go on {people === 1 ? 'this one certificate' : `these ${people} certificates`}{' '}
            only. You will be asked again for the next group.
          </p>
          <Facts
            facts={[
              ['For', title],
              ['Signers', signers.join(', ')],
            ]}
          />
          {withEmail > 0 && (
            <Checkbox
              name="send"
              label={`Send ${amount(withEmail, 'email')} when they are ready`}
              hint={`The last one goes out ${lastDay}.`}
              checked={send}
              onChange={({ target }) => setSend(target.checked)}
            />
          )}
          <PasswordField
            label="Your password"
            name="password"
            autoComplete="current-password"
            hint="We save who approved this and when."
            required
          />
        </Form>
      </Dialog>
    </>
  )
}
