'use client'

import { useRef } from 'react'
import { ButtonLink } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { Field } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import { byHand } from './addresses'
import { onlyAdmins, type Person, problemWords } from './group'
import { sendAgain } from './send-actions'

const shown = 20

/** One row for each certificate that did not arrive, with the reason and what helps. */
export function FixList({
  group,
  people,
  isAdmin,
}: {
  group: number
  people: Person[]
  isAdmin: boolean
}) {
  const place = useRef<HTMLDivElement>(null)
  const say = useToast()
  return (
    <div ref={place} tabIndex={-1} className="outline-none">
      <Box title="Fix and send again">
        <ul className="grid gap-6">
          {people.slice(0, shown).map(({ id, version, name, number, email, status }) => (
            <li key={`${id}-${version}`}>
              <Form
                action={({ email: to }: { email: string }) => sendAgain({ id, version, email: to })}
                onDone={() => {
                  say({ message: `On its way to ${name}` })
                  // The row leaves the list, and the focus must not go with it.
                  place.current?.focus()
                }}
                className="gap-3"
              >
                <Field
                  label={`${name}, ${number}`}
                  name="email"
                  type="email"
                  defaultValue={email ?? ''}
                  hint={isAdmin ? problemWords[status] : `${problemWords[status]} ${onlyAdmins}`}
                  readOnly={!isAdmin}
                  maxLength={254}
                  required
                />
                <div className="flex flex-wrap gap-2">
                  <SubmitButton size="md">
                    Send again<span className="sr-only"> to {name}</span>
                  </SubmitButton>
                  {isAdmin && (
                    <ButtonLink href={byHand(group)} size="md" variant="secondary">
                      Send by hand
                    </ButtonLink>
                  )}
                </div>
              </Form>
            </li>
          ))}
        </ul>
        {people.length > shown && (
          <p className="type-body-sm text-muted">
            These are the first {shown} of {people.length}. The next ones follow when these are
            done.
          </p>
        )}
      </Box>
    </div>
  )
}
