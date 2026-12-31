import { expect, test } from 'vitest'
import { toDraft } from '@/lib/drafts'
import type { Block } from '@/lib/blocks'
import { isAsSeen, isOpen, openFixes, sortNotes, wordsIn, withWords, type Note } from './review'

const text: Block = {
  id: 1,
  type: 'text',
  text: [{ text: 'Seven ' }, { text: 'teams', bold: true }],
}
const list: Block = { id: 2, type: 'list', ordered: false, items: [[{ text: 'One' }]] }
const note = (more: Partial<Note> = {}): Note => ({
  id: 1,
  block: text,
  kind: 'fix',
  words: 'Wrong',
  better: '',
  reviewer: 'Somebody',
  answer: null,
  canChange: false,
  ...more,
})

test('better words go into the main words of a block and leave the rest', () => {
  expect(wordsIn(toDraft(text))).toBe('Seven **teams**')
  expect(withWords(toDraft(list), 'One\nTwo')).toEqual({ ...toDraft(list), items: 'One\nTwo' })
  const quote: Block = { id: 3, type: 'quote', text: 'Old', name: 'Somebody', about: '' }
  expect(withWords(toDraft(quote), 'New')).toEqual({ ...quote, text: 'New' })
})

test('a block is as the reviewer saw it until its words change', () => {
  expect(isAsSeen(toDraft(text), note())).toBe(true)
  expect(isAsSeen(withWords(toDraft(text), ' Seven **teams** '), note())).toBe(true)
  expect(isAsSeen(withWords(toDraft(text), 'Eight **teams**'), note())).toBe(false)
  expect(isAsSeen(toDraft({ ...text, id: 1 }), note({ block: null }))).toBe(false)
  expect(isAsSeen(withWords(toDraft(text), ''), note())).toBe(false)
})

test('a note of a block that is gone is not lost', () => {
  const [there, gone, whole] = [note(), note({ id: 2, block: list }), note({ id: 3, block: null })]
  const sorted = sortNotes([there, gone, whole], [1, undefined])
  expect(sorted).toMatchObject({ whole: [whole], gone: [gone] })
  expect([sorted.at(1), sorted.at(2), sorted.at(undefined)]).toEqual([[there], [gone], []])
})

test('a great part is never open, and an idea does not stop publishing', () => {
  const notes = [note(), note({ answer: 'kept' }), note({ kind: 'idea' }), note({ kind: 'great' })]
  expect(notes.map(isOpen)).toEqual([true, false, true, false])
  expect(openFixes(notes)).toBe(1)
})
