import { expect, test } from 'vitest'
import { mergeEdits } from './merge-edits'

const loaded = { title: 'Git', place: 'Lab', steps: [{ time: '10:00' }], text: '{"a":1,"b":2}' }
/** The form writes the same text in another order. */
const first = { ...loaded, text: '{"b":2,"a":1}' }

test('takes over what only the other person changed, and keeps what only I changed', () => {
  const theirs = { ...loaded, place: 'Hall', steps: [{ time: '11:00' }] }
  const { values, both } = mergeEdits({ loaded, theirs, first, mine: { ...first, title: 'Git 2' } })
  expect(values).toEqual({ ...theirs, title: 'Git 2' })
  expect(both).toEqual([])
})

test('keeps my words where we both changed something, and says so', () => {
  const theirs = { ...loaded, title: 'Theirs', place: 'Hall' }
  const mine = { ...first, title: 'Mine', place: 'Hall' }
  const { values, both } = mergeEdits({ loaded, theirs, first, mine })
  expect(values).toMatchObject({ title: 'Mine', place: 'Hall' })
  expect(both).toEqual(['title'])
})

test('a value that only looks different never writes over theirs', () => {
  const theirs = { ...loaded, text: '{"a":3}' }
  expect(mergeEdits({ loaded, theirs, first, mine: first }).values.text).toBe('{"a":3}')
})

test('what I typed before an earlier merge still counts as mine', () => {
  const mine = { ...first, title: 'Mine' }
  const once = mergeEdits({ loaded, theirs: { ...loaded, place: 'Hall' }, first, mine })
  const theirs = { ...once.values, title: 'Git', place: 'Room 2' }
  const twice = mergeEdits({
    loaded: { ...loaded, place: 'Hall' },
    theirs,
    first: once.values,
    mine: once.values,
    before: once.iChanged,
  })
  expect(twice.values).toMatchObject({ title: 'Mine', place: 'Room 2' })
})

test('a value that somebody emptied is a change too', () => {
  const whole = { title: 'Git', lastDay: '2030-01-02' as string | undefined }
  const { title } = whole
  expect(
    mergeEdits<typeof whole>({
      loaded: whole,
      theirs: whole,
      first: whole,
      mine: { title } as typeof whole,
    }).iChanged,
  ).toEqual(['lastDay'])
})
