'use client'

import { useEffect, useRef, useState } from 'react'
import { Alert } from '@/components/alert'
import { Field } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { HumanCheck } from '@/components/human-check'
import { TextLink } from '@/components/link'
import { enterCode } from './actions'
import type { Team } from './arena'
import { codeField } from './code-field'
import { rememberTeam } from './use-team'

/** Its own file, because `CodeEntry` loads it only for the people who play. */
export function CodeForm({ event, takesFocus }: { event: number; takesFocus: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const [other, setOther] = useState<Team | null>(null)
  useEffect(() => {
    if (takesFocus) box.current?.querySelector('input')?.focus()
  }, [takesFocus])
  return (
    <Form
      action={enterCode}
      onDone={({ team: found }) => {
        rememberTeam(found)
        setOther(found.event === event ? null : found)
      }}
    >
      <div ref={box} className="flex flex-col gap-4 tablet:flex-row">
        <Field {...codeField} required className="min-w-0 flex-1" />
        <SubmitButton variant="primary" className="tablet:mt-7 tablet:self-start">
          Show my team
        </SubmitButton>
      </div>
      <HumanCheck />
      {other && (
        <Alert title={`${other.name} plays in another event`} live>
          <TextLink look="inline" href={other.board}>
            See its board
          </TextLink>
        </Alert>
      )}
    </Form>
  )
}
