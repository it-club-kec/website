'use client'

import { useState } from 'react'
import { Button } from '@/components/button'
import { ChipGroup } from '@/components/choice'
import { TextArea } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import type { ActionResult } from '@/lib/action-result'
import { formValues } from '@/lib/form-values'
import { noteKinds, noteLooks, type NoteKind } from './review'

export type NoteWords = { kind: NoteKind; words: string; better: string }

/** Writes a note. Its only button that sends anything is "Save note", also for the Enter key. */
export function NoteForm({
  note,
  typed,
  now,
  canSave,
  onTyping,
  onSave,
  onClose,
}: {
  note?: NoteWords
  /** What was typed before the form had to move to another place. */
  typed?: NoteWords
  /** The words of the block, to start better ones from. Null where nothing can be replaced. */
  now: string | null
  /** False when somebody else ended the review. The words stay, so nobody has to type them again. */
  canSave: boolean
  onTyping: (words: NoteWords) => void
  onSave: (words: NoteWords) => Promise<ActionResult<unknown>>
  onClose: () => void
}) {
  const start = typed ?? note
  const [suggests, setSuggests] = useState(Boolean(start?.better))
  return (
    <Form
      action={({ better = '', ...typed }: NoteWords) =>
        onSave({ ...typed, better: better.trim() === now?.trim() ? '' : better })
      }
      onDone={onClose}
      className="border border-strong bg-surface p-4"
    >
      <div
        onInput={({ currentTarget }) => {
          const values = formValues(currentTarget.closest('form')!)
          onTyping({ better: '', ...values } as NoteWords)
        }}
        className="grid grid-cols-1 gap-4"
      >
        <ChipGroup
          label="What kind of note is it?"
          name="kind"
          single
          required
          defaultValue={start?.kind ?? 'fix'}
          options={noteKinds.map((kind) => ({ value: kind, label: noteLooks[kind].label }))}
        />
        <TextArea
          label="Your note"
          name="words"
          rows={2}
          required
          autoFocus={!typed}
          maxLength={1000}
          defaultValue={start?.words}
        />
        {suggests && now !== null && (
          <TextArea
            label="Better words"
            name="better"
            hint="The writer can put them into the text with one press."
            rows={3}
            maxLength={5000}
            defaultValue={start?.better || now}
          />
        )}
        {!canSave && (
          <p className="type-body-sm text-muted">
            The review is over, so this cannot be saved. Copy your words if you need them.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {canSave && !suggests && now !== null && now.length <= 5000 && (
            <Button variant="ghost" size="md" onClick={() => setSuggests(true)}>
              Suggest words
            </Button>
          )}
          <Button variant="secondary" size="md" onClick={onClose}>
            {canSave ? 'Cancel' : 'Close'}
          </Button>
          {canSave && <SubmitButton size="md">Save note</SubmitButton>}
        </div>
      </div>
    </Form>
  )
}
