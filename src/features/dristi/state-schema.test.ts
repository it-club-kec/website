import { expect, test } from 'vitest'
import { stateSchema } from './state-schema'

const versions = { nextVersion: 1, edition: '4.0' }
const planned = { ...versions, festival: 1, version: null, after: 'Dristi is on' }
const states = {
  unsure: { ...versions, state: 'unsure', line: '' },
  countdown: { ...planned, state: 'countdown', details: true, own: false },
  own: {
    ...{ ...planned, state: 'countdown', details: false, own: true },
    ...{ to: '2027-01-24T10:00', words: '  Doors\topen in ' },
  },
  on: { ...planned, state: 'on' },
}
const parse = (name: keyof typeof states, more = {}) =>
  stateSchema.safeParse({ ...states[name], ...more })
const wrong = (name: keyof typeof states, more: object) => [
  ...new Set(parse(name, more).error?.issues.map(({ path }) => path.join())),
]

test('takes each of the states, in one line and in Nepal time', () => {
  expect(parse('unsure').success && parse('countdown').success && parse('on').success).toBe(true)
  expect(parse('own', { edition: ' 5.0 ' }).data).toMatchObject({
    ...{ edition: '5.0', to: '2027-01-24T04:15:00.000Z', words: 'Doors open in' },
  })
  expect(parse('on', { edition: ' ' }).data).toMatchObject({ edition: '' })
})

test('refuses what the database refuses, on the right field', () => {
  for (const name of ['unsure', 'countdown', 'on'] as const) {
    for (const edition of ['4,0', '<b>', '.', '1234567890123', 'v४'])
      expect(wrong(name, { edition }), edition).toEqual(['edition'])
  }
  expect(wrong('own', { to: '', words: '' })).toEqual(['to', 'words'])
  expect(wrong('own', { to: '2027-13-01T10:00' })).toEqual(['to'])
  expect(wrong('countdown', { after: ' ' })).toEqual(['after'])
  expect(wrong('on', { after: 'x'.repeat(41) })).toEqual(['after'])
  expect(wrong('unsure', { line: 'x'.repeat(161) })).toEqual(['line'])
  expect(wrong('on', { state: 'maybe' })).toEqual(['state'])
})
