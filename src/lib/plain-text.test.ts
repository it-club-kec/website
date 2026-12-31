import { expect, test } from 'vitest'
import { manyLines, oneLine } from './plain-text'

/** Everything that XML 1.0 allows (2.2, "Characters"). */
const allowed = /^[\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]*$/u

test('no letter that breaks an XML file is left, wherever it stands', () => {
  const codes = Array.from({ length: 0x10000 }, (_, code) => code)
  const letters = codes.map((code) => `a${String.fromCharCode(code)}b`).join(' ')
  expect(oneLine(letters)).toMatch(allowed)
  expect(manyLines(letters)).toMatch(allowed)
  expect(oneLine('a\ufffeb\uffffc\ud83dd')).toBe('abcd')
})

test('Nepali words and emoji stay as they were', () => {
  const words = 'नेपाल क्‍ष 👩‍💻 😀'
  expect(oneLine(words)).toBe(words)
})
