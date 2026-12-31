import type { BadgeTone } from '@/components/badge'
import { fromDraft, toDraft, type Draft, type Kind } from '@/lib/drafts'
import type { Block } from '@/lib/blocks'
import type { PostState } from './draft'

/** What the pages of a review and the server know about notes. The browser gets it, so it has no Zod. */

export const noteKinds = ['fix', 'idea', 'great'] as const
export type NoteKind = (typeof noteKinds)[number]
export type Answer = 'done' | 'used' | 'kept'

export const noteLooks: Record<NoteKind, { label: string; tone: BadgeTone }> = {
  fix: { label: 'Fix this', tone: 'warning' },
  idea: { label: 'Idea', tone: 'info' },
  great: { label: 'Great part', tone: 'success' },
}

export type Note = {
  id: number
  /** As the reviewer saw it. Null when the note is about the whole article. */
  block: Block | null
  kind: NoteKind
  words: string
  /** Better words for the block, written with the marks of the editor. Often ''. */
  better: string
  reviewer: string
  answer: Answer | null
  /** Written by the person who looks at it, and not sent yet. */
  canChange: boolean
}

/** A great part asks for nothing. */
export const isOpen = ({ kind, answer }: Pick<Note, 'kind' | 'answer'>) =>
  kind !== 'great' && answer === null
export const openFixes = (notes: Pick<Note, 'kind' | 'answer'>[]) =>
  notes.filter((note) => note.kind === 'fix' && isOpen(note)).length

export const reviewState = (state: PostState, isSecond: boolean) =>
  state === 'in_review' && isSecond ? 'again' : state
export const reviewLooks: Record<PostState | 'again', { label: string; tone: BadgeTone }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  in_review: { label: 'Waiting', tone: 'info' },
  again: { label: 'Second look', tone: 'brand' },
  changes: { label: 'With the writer', tone: 'warning' },
  published: { label: 'Published', tone: 'success' },
}

const mainField = {
  text: 'text',
  heading: 'text',
  list: 'items',
  image: 'caption',
  code: 'code',
  quote: 'text',
  note: 'text',
  question: 'answer',
} as const satisfies Record<Kind, string>

/** The words of a block that a reviewer can write better. */
export const wordsIn = (draft: Draft): string =>
  (draft as Record<string, unknown>)[mainField[draft.type]] as string
export const withWords = (draft: Draft, words: string) =>
  ({ ...draft, [mainField[draft.type]]: words }) as Draft

/** Nobody changed these words since the reviewer read them. */
export function isAsSeen(draft: Draft, { block }: Note) {
  const now = fromDraft(draft)
  return Boolean(
    block && now?.type === block.type && wordsIn(toDraft(now)) === wordsIn(toDraft(block)),
  )
}

/** Notes by the number of their block, for the blocks that are there. The rest is about a part that is gone. */
export function sortNotes(notes: Note[], there: Iterable<number | undefined>) {
  const ids = new Set(there)
  return {
    whole: notes.filter(({ block }) => block === null),
    gone: notes.filter(({ block }) => block !== null && !ids.has(block.id)),
    /** The ones below this block. */
    at: (id: number | undefined) =>
      notes.filter(({ block }) => id !== undefined && block?.id === id),
  }
}
