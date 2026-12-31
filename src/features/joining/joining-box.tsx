'use client'

import { useState } from 'react'
import { Alert } from '@/components/alert'
import { Badge } from '@/components/badge'
import { Button } from '@/components/button'
import { Switch } from '@/components/choice'
import { Box } from '@/components/dashboard/box'
import { EditedTogether } from '@/components/dashboard/edited-together'
import { Dialog } from '@/components/dialog'
import { Field, TextArea } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { LeaveGuard } from '@/components/leave-guard'
import { useToast } from '@/components/toast'
import type { FormValues } from '@/lib/form-values'
import { amount } from '@/lib/time'
import { useAction } from '@/lib/use-action'
import { useEditing } from '@/lib/use-editing'
import type { JoiningPlan } from './staff'
import { savePlan, setJoining } from './staff-actions'

const names = { opens: 'when it opens', closes: 'when it closes', text: 'the message' }

export function JoiningBox({
  isOpen,
  plan,
  version,
  usualText,
  waiting,
}: {
  isOpen: boolean
  plan: JoiningPlan
  version: number
  /** What the Join page says when nobody wrote something else. */
  usualText: string
  /** How many people get an email when joining opens. */
  waiting: number
}) {
  const say = useToast()
  const [asking, setAsking] = useState(false)
  const [told, setTold] = useState<number>()
  const read = ({ opens, closes, text }: FormValues): JoiningPlan => ({
    opens: String(opens ?? ''),
    closes: String(closes ?? ''),
    // While joining is open its form has no such field, so the words stay as they are.
    text: text === undefined ? plan.text : String(text) === usualText ? '' : String(text),
  })
  const { round, values, both, form, save } = useEditing({ loaded: plan, version, read })

  const change = useAction(setJoining, () => {
    setAsking(false)
    if (isOpen) say({ message: 'Joining is closed' })
    else setTold(waiting)
  })
  const ask = () => setAsking(true)
  const people = amount(waiting, 'person', 'people')

  return (
    <>
      {told !== undefined && isOpen && (
        <Alert tone="success" title="Joining is open" live>
          {told > 0
            ? `${amount(told, 'person on the waiting list gets', 'people on the waiting list get')} the email. Each person is told only once.`
            : 'The form is on the Join page again.'}
        </Alert>
      )}
      <div
        className={
          isOpen
            ? 'grid grid-cols-1 gap-6'
            : 'grid grid-cols-1 items-start gap-6 desktop:grid-cols-[42fr_25fr]'
        }
      >
        <Box
          title={isOpen ? 'Joining is open' : 'Joining is closed'}
          side={<Badge tone={isOpen ? 'success' : 'neutral'}>{isOpen ? 'Open' : 'Closed'}</Badge>}
        >
          <Switch label="New members can join" name="open" checked={isOpen} onChange={ask} />
          <Form
            key={`${round}-${isOpen}`}
            action={(typed: FormValues) =>
              save(typed, (mine, version) => savePlan({ ...mine, version }))
            }
            onDone={({ saved }) => saved && say({ message: 'Saved' })}
          >
            <LeaveGuard saved={null} />
            {both && (
              <EditedTogether
                parts={both.map((part) => names[part])}
                theirs="/dashboard/inbox/joining"
              />
            )}
            <div ref={form} className="grid grid-cols-1 gap-6">
              {!isOpen && (
                <>
                  <p className="text-muted">
                    The Join page now shows a short message and an email box instead of the form.
                  </p>
                  <TextArea
                    label="Message on the page"
                    name="text"
                    maxLength={300}
                    defaultValue={values.text || usualText}
                    required
                  />
                </>
              )}
              <div className="grid grid-cols-1 gap-6 tablet:grid-cols-2 tablet:gap-4">
                {!isOpen && (
                  <Field
                    label="Open by itself on"
                    name="opens"
                    type="datetime-local"
                    defaultValue={values.opens}
                    hint="Nepal time. Empty means by hand."
                  />
                )}
                <Field
                  label="Close by itself on"
                  name="closes"
                  type="datetime-local"
                  defaultValue={values.closes}
                  hint="Nepal time. Empty means by hand."
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <SubmitButton size="md">Save</SubmitButton>
              {isOpen && (
                <Button variant="secondary" size="md" onClick={ask}>
                  Close joining
                </Button>
              )}
            </div>
          </Form>
        </Box>
        {!isOpen && (
          <Box title="When it opens">
            <p>
              {waiting > 0
                ? `The form comes back, and ${people} on the waiting list get one email with a link to it.`
                : 'The form comes back. Nobody is on the waiting list right now.'}
            </p>
            <p className="type-body-sm text-muted">
              It is the same when joining opens by itself. Each person is told only once.
            </p>
            <Button onClick={ask}>Open joining</Button>
          </Box>
        )}
      </div>
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        title={isOpen ? 'Close joining now?' : 'Open joining now?'}
        actions={
          <>
            <Button variant="secondary" onClick={() => setAsking(false)}>
              Not yet
            </Button>
            <Button loading={change.pending} onClick={() => change.run({ open: !isOpen })}>
              {isOpen
                ? 'Close joining'
                : waiting > 0
                  ? `Open and email ${waiting}`
                  : 'Open joining'}
            </Button>
          </>
        }
      >
        <p className="text-muted">
          {isOpen
            ? 'The Join page shows a short message instead of the form. People can leave their email for the next time.'
            : waiting > 0
              ? `The form comes back and ${waiting === 1 ? '1 person gets' : `${waiting} people get`} one email. You cannot take the email back.`
              : 'The form comes back on the Join page.'}
        </p>
        <p role="alert" className="text-danger empty:hidden">
          {!change.pending && change.message}
        </p>
      </Dialog>
    </>
  )
}
