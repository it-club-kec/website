'use client'

import { useState } from 'react'
import { IconButton } from '@/components/button'
import { Field } from '@/components/field'
import { Form } from '@/components/form'
import { useToast } from '@/components/toast'
import { useAction } from '@/lib/use-action'
import { addAddress, removeAddress } from './page-actions'

export function AddressForm() {
  const say = useToast()
  const [round, setRound] = useState(0)
  return (
    <Form
      key={round}
      action={addAddress}
      submit="Add"
      onDone={() => {
        say({ message: 'The address works now' })
        setRound(round + 1)
      }}
    >
      <div className="grid grid-cols-1 gap-4 tablet:grid-cols-2">
        <Field
          label="This address"
          name="from"
          placeholder="/rules"
          hint="It works only where the site has no page."
          maxLength={200}
          autoCapitalize="off"
          spellCheck={false}
          required
        />
        <Field
          label="Leads to"
          name="to"
          placeholder="/house-rules"
          hint="A page of this site."
          maxLength={200}
          autoCapitalize="off"
          spellCheck={false}
          required
        />
      </div>
    </Form>
  )
}

export function RemoveAddress({ id, from, to }: { id: number; from: string; to: string }) {
  const say = useToast()
  const { run, pending } = useAction(
    removeAddress,
    () =>
      say({
        message: 'Removed',
        action: {
          label: 'Undo',
          onPress: () =>
            void addAddress({ from, to }).then((answer) => {
              if (!answer.ok) say({ message: answer.message })
            }),
        },
      }),
    ({ message }) => say({ message }),
  )
  return (
    <IconButton
      icon="delete"
      label={`Remove ${from}`}
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() => run({ id })}
    />
  )
}
