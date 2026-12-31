import { expect, test } from 'vitest'
import type { ShownBlock } from '@/lib/blocks-shown'
import { withExplanations } from './glossary'

const text = (...words: (string | { text: string; code?: true; link?: string; bold?: true })[]) =>
  ({
    type: 'text',
    text: words.map((word) => (typeof word === 'string' ? { text: word } : word)),
  }) as ShownBlock
const marked = (blocks: ShownBlock[]) =>
  JSON.stringify(withExplanations(blocks)).match(/"text":"([^"]*)"(,"bold":true)?,"explain"/g) ?? []

test('a word is explained the first time only, and the text stays the same', () => {
  const blocks = [text('Open IDLE. Then use IDLE again.'), text('IDLE and the Shell.')]
  expect(marked(blocks)).toEqual(['"text":"IDLE","explain"', '"text":"Shell","explain"'])
  const read = (all: ShownBlock[]) =>
    all.map((block) => (block.type === 'text' ? block.text.map((one) => one.text).join('') : ''))
  expect(read(withExplanations(blocks))).toEqual(read(blocks))
})

test('a part of a word, code, links and addresses are left alone', () => {
  expect(
    marked([
      text('Shells, GitHubber, python.org, github.com/Git/x, HTML5 and my_API'),
      text({ text: 'Python', code: true }, { text: 'Git', link: 'https://git-scm.com' }),
      { type: 'heading', text: 'The Shell' },
    ]),
  ).toEqual([])
})

test('bold words stay bold, and lists are read too', () => {
  const list = {
    type: 'list',
    ordered: false,
    items: [[{ text: 'Open the developer tools.' }]],
  } as ShownBlock
  expect(marked([text({ text: 'IDLE', bold: true }), list])).toEqual([
    '"text":"IDLE","bold":true,"explain"',
    '"text":"developer tools","explain"',
  ])
})
