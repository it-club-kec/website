import type { Block } from '@/lib/blocks'
import { fromMarks, toMarks } from './marks'

type Of<Type extends Block['type']> = Extract<Block, { type: Type }>

/** A block while somebody writes it. Words with marks are plain text, and every field may be empty. */
export type Draft =
  | { id?: number; type: 'text'; text: string }
  | { id?: number; type: 'list'; ordered: boolean; items: string }
  | (Omit<Of<'image'>, 'mediaId'> & { mediaId: number | null })
  | Of<'heading'>
  | Of<'quote'>
  | Of<'code'>
  | Of<'note'>
  | Of<'question'>

export type Kind = Draft['type']

const idOf = ({ id }: Block | Draft) => id !== undefined && { id }

/** A draft never changes, it is replaced. So a letter in one block costs no work for the others. */
function remember<T>(work: (draft: Draft) => T) {
  const known = new WeakMap<Draft, { made: T }>()
  return (draft: Draft) => {
    const found = known.get(draft) ?? { made: work(draft) }
    known.set(draft, found)
    return found.made
  }
}

export function toDraft(block: Block): Draft {
  if (block.type === 'text') return { ...idOf(block), type: 'text', text: toMarks(block.text) }
  if (block.type !== 'list') return block
  const items = block.items.map((item) => toMarks(item).replace(/\s*\n\s*/g, ' '))
  return { ...idOf(block), type: 'list', ordered: block.ordered, items: items.join('\n') }
}

/** Null when nothing is filled in, so an empty block never stops anybody from saving. */
export const fromDraft = remember((draft): Block | null => {
  if (draft.type === 'text') {
    const text = fromMarks(draft.text.trim())
    return text.length > 0 ? { ...idOf(draft), type: 'text', text } : null
  }
  if (draft.type === 'list') {
    const items = draft.items
      .split('\n')
      .map((line) => fromMarks(line.trim()))
      .filter((item) => item.length > 0)
    return items.length > 0 ? { ...idOf(draft), type: 'list', ordered: draft.ordered, items } : null
  }
  if (draft.type === 'image') {
    return draft.mediaId ? { ...draft, mediaId: draft.mediaId } : null
  }
  const words = Object.entries(draft).filter(([name]) => !['id', 'type', 'tone'].includes(name))
  return words.some(([, value]) => String(value).trim()) ? draft : null
})

const plain = (marked: string) =>
  fromMarks(marked)
    .map(({ text }) => text)
    .join('')

/** The words that tell people which block this is while it is closed. */
export const summary = remember((draft): string => {
  switch (draft.type) {
    case 'text':
      return plain(draft.text).slice(0, 120)
    case 'heading':
    case 'quote':
      return draft.text
    case 'list':
      return draft.items.split('\n').filter(Boolean).map(plain).join(', ').slice(0, 120)
    case 'code':
      return draft.title || draft.code.trim().split('\n')[0]!
    case 'image':
      return draft.caption
    case 'note':
      return draft.title || draft.text
    case 'question':
      return draft.question
  }
})
