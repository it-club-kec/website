'use client'

import { useRef, useState } from 'react'
import { Badge } from '@/components/badge'
import { Button, IconButton } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { Dialog } from '@/components/dialog'
import { Field, TextArea } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import { formatMoment } from '@/lib/time'
import { addHint, changeHint, removeHint } from './challenge-actions'
import { Question, useFocusAfter, useStillHere } from './dialog-parts'
import { inputMoment } from './moment'

type Hint = { id: number; body: string; shown_at: string }
/** Sent along, so nobody changes words they have not seen. */
const shownNow = ({ body, shown_at }: Hint) => ({ body, shownAt: shown_at })

/** `now` is the time of the page, so the server and the browser write the same words. */
export function HintBox({
  challenge,
  hints,
  now,
}: {
  challenge: number
  hints: Hint[]
  now: number
}) {
  const [open, setOpen] = useState<{ what: 'write' | 'remove'; hint?: Hint } | null>(null)
  const [last, setLast] = useState(open)
  const addButton = useRef<HTMLButtonElement>(null)
  const say = useToast()
  const show = (next: NonNullable<typeof open>) => {
    setLast(next)
    setOpen(next)
  }
  const close = () => setOpen(null)
  const hint = last?.hint
  useFocusAfter(open !== null, () => addButton.current)
  return (
    <Box title="Hints">
      {hints.length === 0 && <p className="type-body-md text-muted">No hints yet.</p>}
      {hints.length > 0 && (
        <ul className="grid grid-cols-1 gap-3">
          {hints.map((one, index) => {
            const isShown = Date.parse(one.shown_at) <= now
            return (
              <li
                key={one.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 border border-default px-4 py-2"
              >
                <div className="grid min-w-0 flex-1 basis-40 gap-1">
                  <p className="type-label-lg whitespace-pre-line wrap-anywhere">{one.body}</p>
                  <p className="type-body-sm text-muted">
                    {isShown ? 'Shown since' : 'Shows on'} {formatMoment(one.shown_at)}
                  </p>
                </div>
                {!isShown && <Badge>Not yet</Badge>}
                <div className="flex">
                  <IconButton
                    variant="ghost"
                    size="md"
                    icon="edit"
                    label={`Change hint ${index + 1}`}
                    onClick={() => show({ what: 'write', hint: one })}
                  />
                  <IconButton
                    variant="ghost"
                    size="md"
                    icon="delete"
                    label={`Delete hint ${index + 1}`}
                    onClick={() => show({ what: 'remove', hint: one })}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <div>
        <Button
          ref={addButton}
          variant="secondary"
          size="md"
          onClick={() => show({ what: 'write' })}
        >
          Add a hint
        </Button>
      </div>
      <Dialog
        open={open?.what === 'write'}
        onClose={close}
        title={hint ? 'Change the hint' : 'Add a hint'}
      >
        <HintForm challenge={challenge} hint={hint} onClose={close} />
      </Dialog>
      <Dialog open={open?.what === 'remove'} onClose={close} title="Delete this hint?">
        {hint && (
          <Question
            action={() => removeHint({ id: hint.id, was: shownNow(hint) })}
            onDone={() => say({ message: 'The hint is gone' })}
            onClose={close}
            button="Delete"
            danger
          >
            <p className="text-muted">
              You cannot bring it back. Players who read it already know it.
            </p>
          </Question>
        )}
      </Dialog>
    </Box>
  )
}

/** The dialog makes this new each time it opens. */
function HintForm({
  challenge,
  hint,
  onClose,
}: {
  challenge: number
  hint?: Hint
  onClose: () => void
}) {
  const here = useStillHere()
  const say = useToast()
  return (
    <Form
      action={(typed: { body: string; shown?: string }) =>
        hint
          ? changeHint({ ...typed, id: hint.id, was: shownNow(hint) })
          : addHint({ ...typed, challenge })
      }
      onDone={() => {
        if (here.current) onClose()
        say({ message: 'Saved' })
      }}
      actions={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton>Save</SubmitButton>
        </>
      }
    >
      <TextArea
        label="Hint"
        name="body"
        rows={3}
        defaultValue={hint?.body}
        maxLength={500}
        required
      />
      <Field
        label="Show it from"
        name="shown"
        type="datetime-local"
        defaultValue={inputMoment(hint?.shown_at ?? null)}
        hint="Leave empty to show it now. Hints cost no points."
      />
    </Form>
  )
}
