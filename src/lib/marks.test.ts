import { expect, test } from 'vitest'
import type { RichText } from '@/lib/blocks'
import { fromMarks, tidy, toMarks } from './marks'

test.each<[string, RichText]>([
  ['plain words', [{ text: 'plain words' }]],
  ['a **bold** word', [{ text: 'a ' }, { text: 'bold', bold: true }, { text: ' word' }]],
  ['*slanted*', [{ text: 'slanted', italic: true }]],
  ['***both***', [{ text: 'both', bold: true, italic: true }]],
  [
    '**a *b***',
    [
      { text: 'a ', bold: true },
      { text: 'b', bold: true, italic: true },
    ],
  ],
  ['run `ls *`', [{ text: 'run ' }, { text: 'ls *', code: true }]],
  [
    'see [our **guides**](/guides)',
    [
      { text: 'see ' },
      { text: 'our ', link: '/guides' },
      { text: 'guides', bold: true, link: '/guides' },
    ],
  ],
  ['a snake_case_name', [{ text: 'a snake_case_name' }]],
])('%s', (marked, text) => {
  expect(fromMarks(marked)).toEqual(text)
  expect(toMarks(text)).toBe(marked)
})

test('a sign that marks nothing stays a sign', () => {
  for (const words of [
    'SELECT * FROM events',
    '5 * 3 * 2 = 30',
    '**never closed',
    '*.js and *.ts',
    'one ` alone',
    '[brackets] and (more)',
    '****',
    'a \\ b',
    'KEC{f1ag}',
  ]) {
    expect(fromMarks(words), words).toEqual([{ text: words }])
    expect(toMarks([{ text: words }]), words).toBe(words)
  }
})

test('a link that is not safe stays plain text', () => {
  for (const words of ['[a](javascript:alert)', '[a](//evil.test)', '[a](http://old.test)']) {
    expect(fromMarks(words)).toEqual([{ text: words }])
  }
})

test('what looks like a mark but is not one survives', () => {
  const words = 'write **bold** or [a](/b) or `c` \\*'
  const marked = toMarks([{ text: words }])
  expect(marked).toBe('write \\*\\*bold\\*\\* or \\[a\\](/b) or \\`c\\` \\\\\\*')
  expect(fromMarks(marked)).toEqual([{ text: words }])
})

test('nothing gives nothing', () => {
  expect(fromMarks('')).toEqual([])
  expect(fromMarks('  \n ')).toEqual([])
})

test('any text comes back as it was', () => {
  let seed = 7
  const pick = <T>(list: readonly T[]) => {
    seed = (seed * 48_271) % 2_147_483_647
    return list[seed % list.length]!
  }
  const signs = [
    'a',
    'é',
    'क',
    ' ',
    '*',
    '**',
    '`',
    '\\',
    '[',
    ']',
    '(',
    ')',
    '_',
    '\n',
    '](',
    'b c',
  ]
  const links = [undefined, undefined, '/a', 'https://a.test/x_(y)', 'mailto:a@b.test']
  for (let round = 0; round < 3_000; round++) {
    const text = Array.from({ length: pick([1, 2, 3, 4]) }, () => {
      const link = pick(links)
      return {
        text: Array.from({ length: pick([1, 2, 3, 5]) }, () => pick(signs)).join(''),
        ...(pick([true, false]) && { bold: true as const }),
        ...(pick([true, false]) && { italic: true as const }),
        ...(pick([true, false, false]) && { code: true as const }),
        ...(link && { link }),
      }
    })
    const clean = tidy(text)
    expect(tidy(clean)).toEqual(clean)
    expect(fromMarks(toMarks(text)), JSON.stringify(text)).toEqual(clean)
  }
})
