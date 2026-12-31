'use client'

import { useState, type MouseEvent } from 'react'
import type { z } from 'zod'
import { Alert } from '@/components/alert'
import { Button } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { Field, Select, TextArea } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import type { ActionResult } from '@/lib/action-result'
import { formValues } from '@/lib/form-values'
import { amount } from '@/lib/time'
import { useAction } from '@/lib/use-action'
import { sendTest, writeToPeople } from './staff-actions'
import { audiences, writeSchema, type Audience } from './staff-schema'

type Letter = z.input<typeof writeSchema>

/** The database sends one email to the whole group from here on, see `private.tell`. */
const mostAlone = 20

/** `people` says how many are in each group. Groups without anybody are left out. */
export function WriteForm({ event, people }: { event: number; people: Record<Audience, number> }) {
  const say = useToast()
  const [round, setRound] = useState(0)
  const groups = (Object.keys(audiences) as Audience[]).filter((group) => people[group] > 0)
  const [to, setTo] = useState(groups[0] ?? 'seat')
  const count = people[to] ?? 0
  const test = useAction(
    sendTest,
    ({ email }) => say({ message: `Sent to ${email}` }),
    ({ message, fields }) => say({ message: Object.values(fields ?? {})[0] ?? message }),
  )

  // Enter in the subject also sends a form, so nothing goes out before the answer to this question.
  const [letter, setLetter] = useState<Letter | null>(null)
  const [isAsking, setIsAsking] = useState(false)
  const send = useAction(writeToPeople, ({ people }) => {
    setIsAsking(false)
    setRound((now) => now + 1)
    setTo(groups[0] ?? 'seat')
    say({ message: `${amount(people, 'email is', 'emails are')} on the way` })
  })

  async function ask(typed: Letter): Promise<ActionResult<Letter>> {
    const { error } = writeSchema.safeParse(typed)
    if (!error) return { ok: true, data: typed }
    const fields = Object.fromEntries(error.issues.map(({ path, message }) => [path[0], message]))
    return { ok: false, problem: 'invalid', message: 'Check the marked fields.', fields }
  }

  function tryIt({ currentTarget }: MouseEvent<HTMLButtonElement>) {
    const { subject, message } = formValues(currentTarget.form!)
    test.run({ event, subject: String(subject ?? ''), message: String(message ?? '') })
  }

  if (groups.length === 0) {
    return <p className="text-muted">Nobody has signed up yet, so there is nobody to write to.</p>
  }
  return (
    <>
      <Form
        key={round}
        action={ask}
        requestId
        extra={{ event }}
        onDone={(checked) => {
          setLetter(checked)
          setIsAsking(true)
        }}
      >
        <Select
          label="To"
          name="to"
          options={groups.map((group) => ({
            value: group,
            label: `${audiences[group]}, ${amount(people[group], 'person', 'people')}`,
          }))}
          defaultValue={groups[0]}
          onChange={(event) => setTo(event.target.value as Audience)}
          required
        />
        <Field label="Subject" name="subject" maxLength={120} required />
        <TextArea
          label="Message"
          name="message"
          maxLength={4000}
          hint={`The email starts with “Hi” and the name.${count > mostAlone ? ' It goes to everybody as one group email, so write nothing for one person only.' : ''}`}
          required
        />
        <div className="flex flex-wrap gap-3">
          <SubmitButton size="md">Send to {amount(count, 'person', 'people')}</SubmitButton>
          <Button variant="secondary" size="md" loading={test.pending} onClick={tryIt}>
            Send me a test
          </Button>
        </div>
      </Form>
      <Dialog
        open={isAsking}
        onClose={() => setIsAsking(false)}
        title={`Send to ${amount(count, 'person', 'people')}?`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setIsAsking(false)}>
              Cancel
            </Button>
            <Button loading={send.pending} onClick={() => letter && send.run(letter)}>
              Send
            </Button>
          </>
        }
      >
        <p className="text-muted">This cannot be taken back.</p>
        {send.message && (
          <Alert tone="danger" title={Object.values(send.fields)[0] ?? send.message} live />
        )}
      </Dialog>
    </>
  )
}
