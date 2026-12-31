import { expect, test } from 'vitest'
import { cleanWords } from './words'

test.each([
  ['  Python \n FIRST ', 'python first'],
  ['a\u0000b', 'a b'],
  ['e\u0301cole', '\u00e9cole'],
  ['काठमाडौं', 'काठमाडौं'],
  [' \t ', ''],
])('%j becomes %j', (typed, clean) => expect(cleanWords(typed)).toBe(clean))

test('long text is cut, and never in the middle of a sign', () => {
  const cut = cleanWords(`${'x'.repeat(79)}😀 more`)
  expect(cut).toHaveLength(80)
  expect(cut.isWellFormed()).toBe(true)
})
