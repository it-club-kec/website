'use client'

import { useState } from 'react'
import { Alert } from '@/components/alert'
import { Badge } from '@/components/badge'
import { Box } from '@/components/dashboard/box'
import { Field } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import { setFlag } from './challenge-actions'

export function FlagBox({ challenge, hasFlag }: { challenge: number; hasFlag: boolean }) {
  const [round, setRound] = useState(0)
  const say = useToast()
  return (
    <Box
      title="Flag"
      side={
        <Badge tone={hasFlag ? 'success' : 'warning'}>{hasFlag ? 'Flag is set' : 'No flag'}</Badge>
      }
    >
      <Form
        key={round}
        action={(typed: { flag: string }) => setFlag({ ...typed, challenge })}
        onDone={() => {
          setRound(round + 1)
          say({ message: 'The flag is set' })
        }}
      >
        <Field
          label={hasFlag ? 'New flag' : 'Correct answer'}
          name="flag"
          hint="Capital letters count. Spaces before and after it do not."
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={500}
          required
        />
        <SubmitButton size="md" variant="secondary" className="justify-self-start">
          {hasFlag ? 'Replace the flag' : 'Set the flag'}
        </SubmitButton>
      </Form>
      <Alert title="Nobody can read the flag back">
        We save it scrambled, so this page cannot show the flag again, not even to you. Keep it
        somewhere safe.
        {hasFlag && ' When you replace it, teams that solved this keep their points.'}
      </Alert>
    </Box>
  )
}
