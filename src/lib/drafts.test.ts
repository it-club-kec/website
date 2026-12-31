import { expect, test } from 'vitest'
import { blocksField, blocksSchema, type Block } from '@/lib/blocks'
import { fromDraft, summary, toDraft, type Draft } from './drafts'

const blocks: Block[] = [
  { type: 'heading', text: 'Know the flag' },
  { type: 'text', text: [{ text: 'It looks like ' }, { text: 'KEC{}', code: true }] },
  { type: 'list', ordered: true, items: [[{ text: 'one' }], [{ text: 'two', bold: true }]] },
  { type: 'quote', text: 'Read it twice.', name: 'Made-up Person', about: 'Organizer' },
  { type: 'code', title: 'Terminal', code: 'echo a\n  echo b' },
  { type: 'image', mediaId: 7, caption: '' },
  { type: 'note', tone: 'warning', title: 'Careful', text: 'Ask first.' },
  { type: 'question', question: 'Who can come?', answer: 'Everybody.' },
]

test('every kind of block goes into the editor and comes back the same', () => {
  expect(blocks.map((block) => fromDraft(toDraft(block)))).toEqual(blocks)
  expect(blocksField.parse(JSON.stringify(blocks))).toEqual(blocks)

  const numbered = blocks.map((block, index) => ({ ...block, id: index + 1 }))
  expect(numbered.map((block) => fromDraft(toDraft(block)))).toEqual(numbered)
  expect(blocksField.parse(JSON.stringify(numbered))).toEqual(numbered)
})

test('an empty block is left out, a half-filled one is sent and refused', () => {
  const empty: Draft[] = [
    { type: 'text', text: ' ' },
    { type: 'heading', text: '' },
    { type: 'list', ordered: false, items: '\n' },
    { type: 'image', mediaId: null, caption: '' },
    { type: 'code', title: '', code: '' },
    { type: 'quote', text: '', name: '', about: '' },
    { type: 'note', tone: 'info', title: '', text: '' },
    { type: 'question', question: '', answer: '' },
  ]
  for (const draft of empty) expect(fromDraft({ ...draft, id: 1 })).toBeNull()
  const half = fromDraft({ type: 'question', question: 'Who?', answer: '' })
  const answer = blocksSchema.safeParse([half])
  expect(answer.error?.issues.map(({ path, message }) => [path.join('.'), message])).toEqual([
    ['0.answer', 'Fill this in.'],
  ])
})

test('a list drops its empty lines, and a line cannot hide a second one', () => {
  expect(fromDraft({ type: 'list', ordered: false, items: 'one\n\n  \n two ' })).toEqual({
    type: 'list',
    ordered: false,
    items: [[{ text: 'one' }], [{ text: 'two' }]],
  })
  const odd: Block = { type: 'list', ordered: false, items: [[{ text: 'a\nb' }]] }
  expect(toDraft(odd)).toMatchObject({ items: 'a b' })
})

test('a closed block shows its first words without marks', () => {
  expect(blocks.map((block) => summary(toDraft(block)))).toEqual([
    'Know the flag',
    'It looks like KEC{}',
    'one, two',
    'Read it twice.',
    'Terminal',
    '',
    'Careful',
    'Who can come?',
  ])
})

test('what is not JSON is refused with words', () => {
  expect(blocksField.safeParse('[{').error?.issues[0]?.message).toContain('could not read')
  expect(blocksField.safeParse('{"type":"text"}').success).toBe(false)
})
