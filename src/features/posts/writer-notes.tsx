'use client'

import { useState, type ReactNode } from 'react'
import type { Draft } from '@/lib/drafts'
import { Button } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { Dialog } from '@/components/dialog'
import { amount, formatMoment } from '@/lib/time'
import { isAsSeen, isOpen, sortNotes, withWords, wordsIn, type Answer, type Note } from './review'
import { ReviewNote } from './review-note'

export type Asked = { words: string; reviewer_name: string; created_at: string }

/** What the reviewer wrote to the writer, and how far the writer is. */
export function AskedBox({ notes, asked }: { notes: Note[]; asked: Asked | null }) {
  const done = notes.filter((note) => !isOpen(note)).length
  return (
    <Box
      title={
        notes.length > 0 ? `${done} of ${amount(notes.length, 'note')} done` : 'What to change'
      }
    >
      {asked?.words && (
        <p className="type-body-md whitespace-pre-line wrap-anywhere">{asked.words}</p>
      )}
      {asked && (
        <p className="type-body-sm text-muted">
          From {asked.reviewer_name || 'a reviewer'}, {formatMoment(asked.created_at)}
        </p>
      )}
    </Box>
  )
}

/** The notes for the editor: `slots` go into `Writer`, `dialog` anywhere below it. */
export function useWriterNotes({
  notes,
  canAnswer,
  onAnswer,
}: {
  notes: Note[]
  canAnswer: boolean
  onAnswer: (note: Note, how: Answer) => void
}) {
  const [choice, setChoice] = useState<{ note: Note; mine: string; use: () => void } | null>(null)
  const [isChoosing, setIsChoosing] = useState(false)

  function show(note: Note, draft?: Draft, change?: (next: Draft) => void) {
    let buttons: ReactNode = null
    if (canAnswer && isOpen(note) && note.better && draft && change) {
      const use = () => {
        change(withWords(draft, note.better))
        onAnswer(note, 'used')
      }
      const askFirst = () => {
        setChoice({ note, mine: wordsIn(draft), use })
        setIsChoosing(true)
      }
      buttons = (
        <>
          <Button size="md" onClick={isAsSeen(draft, note) ? use : askFirst}>
            Use it
          </Button>
          <Button variant="secondary" size="md" onClick={() => onAnswer(note, 'kept')}>
            Keep mine
          </Button>
        </>
      )
    } else if (canAnswer && isOpen(note)) {
      buttons = (
        <Button variant="secondary" size="md" onClick={() => onAnswer(note, 'done')}>
          Done
        </Button>
      )
    }
    return (
      <ReviewNote key={note.id} note={note} done={!isOpen(note)}>
        {buttons}
      </ReviewNote>
    )
  }

  const group = (title: string, list: Note[]) =>
    list.length > 0 && (
      <section aria-label={title} className="grid grid-cols-1 gap-3">
        <h3 className="type-label-lg">{title}</h3>
        {list.map((note) => show(note))}
      </section>
    )

  const decide = (how: 'used' | 'kept') => {
    setIsChoosing(false)
    if (!choice) return
    if (how === 'used') choice.use()
    else onAnswer(choice.note, 'kept')
  }

  return {
    slots: notes.length > 0 && {
      above: (drafts: Draft[]) => {
        const { gone, whole } = sortNotes(
          notes,
          drafts.map(({ id }) => id),
        )
        return (
          <>
            {group('About a part that is gone', gone)}
            {group('About all of it', whole)}
          </>
        )
      },
      under: (draft: Draft, change: (next: Draft) => void) =>
        notes
          .filter(({ block }) => draft.id !== undefined && block?.id === draft.id)
          .map((note) => show(note, draft, change)),
    },
    dialog: (
      <Dialog
        open={isChoosing}
        onClose={() => setIsChoosing(false)}
        title="You changed this text already"
        actions={
          <>
            <Button variant="secondary" onClick={() => decide('kept')}>
              Keep mine
            </Button>
            <Button onClick={() => decide('used')}>Use it</Button>
          </>
        }
      >
        <div className="grid max-h-[50dvh] grid-cols-1 gap-4 overflow-y-auto whitespace-pre-line wrap-anywhere">
          <div>
            <p className="type-body-sm text-muted">Yours now</p>
            <p>{choice?.mine}</p>
          </div>
          <div>
            <p className="type-body-sm text-muted">Better words</p>
            <p>{choice?.note.better}</p>
          </div>
        </div>
      </Dialog>
    ),
  }
}
