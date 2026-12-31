import { describe, expect, test } from 'vitest'
import { blocksSchema, type Block, type RichText } from '@/lib/blocks'
import { fromMarkdown, keepIds, toMarkdown, type Article } from '.'
import { tidyBlock } from './tidy'

const read = (text: string) => fromMarkdown(text)
const kinds = (text: string) => read(text).problems.map(({ kind }) => kind)
const say = (text: string): RichText => [{ text }]

const full: Article = {
  title: 'Put your first page online',
  summary: 'After this guide: your own page is on the internet, for free.',
  theme: 'code',
  level: 'beginner',
  link: 'your-first-page',
  blocks: [
    { type: 'heading', text: 'Make a folder' },
    {
      type: 'text',
      text: [
        { text: 'Make a folder with the name ' },
        { text: 'my-page', bold: true },
        { text: ' and open it in ' },
        { text: 'your editor', link: 'https://example.com/editor' },
        { text: '. Run ' },
        { text: 'ls', code: true },
        { text: '.' },
      ],
    },
    { type: 'list', ordered: false, items: [say('One'), say('Two')] },
    { type: 'list', ordered: true, items: [say('First'), say('Second')] },
    { type: 'code', title: 'html', code: '<h1>Hello</h1>\n' },
    { type: 'code', title: 'My "own" file', code: '```\nnot the end\n```' },
    { type: 'image', mediaId: 7, caption: 'Our lab [at night]' },
    {
      type: 'quote',
      text: 'Read it twice.\n\nThen again.',
      name: 'A, B',
      about: 'Organizer, Hack Night',
    },
    { type: 'quote', text: '— not a name', name: '', about: '' },
    { type: 'note', tone: 'info', title: 'Good to know', text: 'You can change everything later.' },
    { type: 'note', tone: 'danger', title: 'Stop', text: 'Never share a password.' },
    { type: 'question', question: 'Is it free?', answer: 'Yes.\nAlways.' },
  ],
}

test('an article reads well as Markdown', () => {
  expect(toMarkdown(full)).toMatchInlineSnapshot(`
    "---
    title: Put your first page online
    summary: "After this guide: your own page is on the internet, for free."
    theme: code
    level: beginner
    link: your-first-page
    ---

    ## Make a folder

    Make a folder with the name **my-page** and open it in [your editor](https://example.com/editor). Run \`ls\`.

    - One
    - Two

    1. First
    2. Second

    \`\`\`html
    <h1>Hello</h1>

    \`\`\`

    \`\`\`\`text title="My &#34;own&#34; file"
    \`\`\`
    not the end
    \`\`\`
    \`\`\`\`

    ![Our lab \\[at night\\]](media:7)

    > Read it twice.
    >
    > Then again.
    >
    > — A\\, B, Organizer, Hack Night

    > &mdash; not a name

    > [!NOTE]
    > You can change everything later.

    > [!CAUTION]
    > **Stop**
    >
    > Never share a password.

    > [!QUESTION]
    > **Is it free?**
    >
    > Yes.\\
    > Always.
    "
  `)
})

test('everything comes back, without a problem', () => {
  const { problems, ...article } = read(toMarkdown(full))
  expect(problems).toEqual([])
  expect(article).toEqual(full)
})

// ------------------------------------------------------------------ made-up articles

/** Always the same numbers, so a failure can be repeated. */
function dice(seed: number) {
  let state = seed
  const roll = (sides: number) => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648
    return Math.floor((state / 2_147_483_648) * sides)
  }
  const pick = <T>(from: readonly T[]) => from[roll(from.length)]!
  return { roll, pick }
}

const bits = [
  'word',
  'नमस्ते',
  'क्लब',
  ' ',
  ' ',
  ' ',
  '  ',
  '\n',
  '\n\n',
  '*',
  '**',
  '_',
  '`',
  '``',
  '[',
  ']',
  '(',
  ')',
  '!',
  '#',
  '## ',
  '- ',
  '+ ',
  '1. ',
  '1) ',
  '> ',
  '\\',
  '|',
  '| a |',
  '~',
  '~~',
  '<b>',
  '</b>',
  '<!--',
  '&amp;',
  '&',
  ':',
  '"',
  "'",
  ',',
  '—',
  '--',
  '---',
  '===',
  '[!NOTE]',
  '[x] ',
  'https://example.com',
  'www.example.com',
  'a@example.com',
  '😀',
  '\t',
  '.',
  '=',
  '[^1]',
  '```',
  '    ',
  '\u00a0',
  '{',
  '$',
  'e\u0301',
  '/',
  '…',
]
function madeUp(seed: number): Block[] {
  const { roll, pick } = dice(seed)
  const words = (most: number, max = 1_000) => {
    const text = Array.from({ length: 1 + roll(most) }, () => pick(bits)).join('')
    return text.slice(0, max).trim() || 'x'
  }
  const rich = (): RichText =>
    Array.from({ length: 1 + roll(5) }, () => ({
      text: Array.from({ length: 1 + roll(4) }, () => pick(bits)).join(''),
      ...(roll(3) === 0 && { bold: true as const }),
      ...(roll(3) === 0 && { italic: true as const }),
      ...(roll(5) === 0 && { code: true as const }),
      ...(roll(4) === 0 && {
        link: pick(['https://example.com/a_(b)?c=1&d=*', '/join', 'mailto:a@example.com']),
      }),
    }))
  const makers: (() => Block)[] = [
    () => ({ type: 'text', text: rich() }),
    () => ({ type: 'text', text: rich() }),
    () => ({ type: 'heading', text: words(6, 160) }),
    () => ({
      type: 'list',
      ordered: roll(2) === 0,
      items: Array.from({ length: 1 + roll(3) }, rich),
    }),
    () => ({
      type: 'quote',
      text: words(8, 500),
      name: roll(2) ? words(3, 80) : '',
      about: roll(2) ? words(3, 80) : '',
    }),
    () => ({ type: 'code', title: roll(2) ? words(3, 80) : '', code: words(8) }),
    () => ({ type: 'image', mediaId: 1 + roll(99), caption: roll(2) ? words(4, 200) : '' }),
    () => ({
      type: 'note',
      tone: pick(['info', 'success', 'warning', 'danger']),
      title: words(3, 80),
      text: words(8, 500),
    }),
    () => ({ type: 'question', question: words(4, 160), answer: words(8) }),
  ]
  return Array.from({ length: 1 + roll(5) }, () => pick(makers)())
}

test('1,500 random articles come back as they were', () => {
  for (let seed = 1; seed <= 1_500; seed++) {
    const blocks = madeUp(seed).flatMap((block) => tidyBlock(block) ?? [])
    const text = toMarkdown({ blocks })
    const again = read(text)
    expect({ seed, text, blocks: again.blocks }).toEqual({ seed, text, blocks })
    expect({ seed, text, problems: again.problems }).toEqual({ seed, text, problems: [] })
  }
}, 30_000)

test('making it tidy takes away spaces and nothing else', () => {
  const words = (value: unknown): string => {
    if (Array.isArray(value)) return value.map(words).join('')
    if (typeof value === 'object' && value) return Object.values(value).map(words).join('')
    return typeof value === 'string' ? value.replace(/\s/g, '') : ''
  }
  const bare = (text: RichText) => text.map((span) => span.text)
  const shown = (blocks: Block[]) =>
    words(
      blocks.map((block) => {
        if (block.type === 'text') return bare(block.text)
        return block.type === 'list' ? block.items.map(bare) : block
      }),
    )
  for (let seed = 1; seed <= 500; seed++) {
    const before = madeUp(seed).filter((block) => tidyBlock(block))
    expect(shown(before.flatMap((block) => tidyBlock(block) ?? []))).toBe(shown(before))
  }
})

// ------------------------------------------------------------------ files from elsewhere

describe('a file from elsewhere', () => {
  test('gives its title, what is about it, and says what we do not use', () => {
    const { blocks, problems, ...words } = read(
      `---\nTitle: 'It''s here' # new\ndescription: >\n  Two lines\n  of words\ntags:\n  - one\nslug: my-page\n---\n# Not the title\n\nHi`,
    )
    expect(words).toEqual({ title: "It's here", summary: 'Two lines of words', link: 'my-page' })
    expect(blocks.map(({ type }) => type)).toEqual(['heading', 'text'])
    expect(problems).toEqual([
      { kind: 'about', line: 6, detail: 'tags' },
      { kind: 'headings', line: 10 },
    ])
  })
  test('takes a large heading at the top as the title, only when there is one', () => {
    expect(read('# My *first* page\n\nHi')).toEqual({
      title: 'My first page',
      blocks: [{ type: 'text', text: say('Hi') }],
      problems: [],
    })
    expect(fromMarkdown('# Rules', { hasTitle: false }).blocks).toEqual([
      { type: 'heading', text: 'Rules' },
    ])
  })
  test('a line at the top is not always about the article', () => {
    expect(read('---\nHello you\n---\n\nHi').title).toBeUndefined()
    expect(read('---\nopen: yes\n\nNo end').blocks).toHaveLength(2)
  })
  test('one new line is a space, two are a new part', () => {
    expect(read('one\ntwo\n\nthree').blocks).toEqual([
      { type: 'text', text: say('one two') },
      { type: 'text', text: say('three') },
    ])
  })
  test('keeps plain addresses as links', () => {
    expect(read('See https://example.com/a. Or <https://b.example>.').blocks).toEqual([
      {
        type: 'text',
        text: [
          { text: 'See ' },
          { text: 'https://example.com/a', link: 'https://example.com/a' },
          { text: '. Or ' },
          { text: 'https://b.example', link: 'https://b.example' },
          { text: '.' },
        ],
      },
    ])
  })
  test('links that could do harm are only words', () => {
    const { blocks, problems } = read(
      '[a](javascript:alert(1)) [b](data:text/html,x) [c](//evil.example) [d](http://old.example) [e][x]\n\n[x]: JaVaScRiPt:1',
    )
    expect(blocks).toEqual([{ type: 'text', text: say('a b c d e') }])
    expect(problems.map(({ kind, detail }) => [kind, detail])).toEqual([
      ['link', 'javascript:alert(1)'],
      ['link', 'data:text/html,x'],
      ['link', '//evil.example'],
      ['link', 'http://old.example'],
      ['link', 'JaVaScRiPt:1'],
    ])
  })
  test('HTML goes and its words stay', () => {
    const { blocks, problems } = read(
      'one <b onclick="x()">two</b><br>three\n\n<div><script>alert(1)</script>\nwords</div>\n',
    )
    expect(JSON.stringify(blocks)).not.toMatch(/[<>]/)
    expect(JSON.stringify(blocks)).toContain('two\\nthree')
    expect(JSON.stringify(blocks)).toContain('words')
    expect(problems.every(({ kind }) => kind === 'html')).toBe(true)
  })
  test('words in angle brackets that are no HTML stay as they are', () => {
    const text = 'A vector<int> for ssh <user>@host.\n\n<name>\n\n## The <T> in Box<T>'
    const { blocks, problems } = read(text)
    expect(blocks).toEqual([
      { type: 'text', text: say('A vector<int> for ssh <user>@host.') },
      { type: 'text', text: say('<name>') },
      { type: 'heading', text: 'The <T> in Box<T>' },
    ])
    expect(problems).toEqual([])
    expect(read(toMarkdown({ blocks })).blocks).toEqual(blocks)
  })
  test.each(['Use <Button> here.', 'Use <Link to="x"> here.', 'A List<Button> here.', '<Table>'])(
    'the name of a component stays: %s',
    (text) => {
      expect(read(text)).toEqual({ blocks: [{ type: 'text', text: say(text) }], problems: [] })
    },
  )
  test('pictures of other sites are named, with their place', () => {
    const { blocks, problems } = read('Look:\n\n![Our lab](https://other.example/a.png)\n\nNice.')
    expect(blocks).toHaveLength(2)
    expect(problems).toEqual([{ kind: 'picture', line: 3, detail: 'Our lab', at: 1 }])
    expect(read('![x](media:0) ![y](media:-1)').blocks).toEqual([])
  })
  test('a list inside a list becomes one, and code in a list cuts it', () => {
    const { blocks, problems } = read(
      '1. One\n   - Inside\n2. Two\n\n   ```sh\n   ls\n   ```\n3. Three',
    )
    expect(blocks).toEqual([
      { type: 'list', ordered: true, items: [say('One'), say('Inside'), say('Two')] },
      { type: 'code', title: 'sh', code: 'ls' },
      { type: 'list', ordered: true, items: [say('Three')] },
    ])
    expect(problems.map(({ kind, line }) => [kind, line])).toEqual([
      ['nested', 2],
      ['cut', 5],
    ])
  })
  test('says what else changed', () => {
    expect(kinds('| a | b |\n| - | - |\n| 1 | 2 |')).toEqual(['table'])
    expect(read('| a | b |\n| - | - |\n| 1 | **2** |').blocks).toEqual([
      {
        type: 'list',
        ordered: false,
        items: [say('a | b'), [{ text: '1 | ' }, { text: '2', bold: true }]],
      },
    ])
    expect(kinds('a[^1]\n\n[^1]: More')).toEqual(['footnote', 'footnote'])
    expect(kinds('~~old~~')).toEqual(['crossed'])
    expect(kinds('- [x] done')).toEqual(['tasks'])
    expect(kinds('3. three')).toEqual(['numbers'])
    expect(kinds('a\n\n---\n\nb')).toEqual(['line'])
    expect(kinds('## Use `ls`')).toEqual(['plain'])
    expect(kinds('### Small')).toEqual(['headings'])
  })
  test('quotes and notes as other apps write them', () => {
    const one = (text: string) => read(text).blocks[0]
    expect(one('> Read it.\n> -- Ada, Speaker')).toEqual({
      type: 'quote',
      text: 'Read it.',
      name: 'Ada',
      about: 'Speaker',
    })
    expect(one('> [!tip] Save **often**\n> Press Ctrl and S.')).toEqual({
      type: 'note',
      tone: 'success',
      title: 'Save often',
      text: 'Press Ctrl and S.',
    })
    expect(one('> [!IMPORTANT]\n> Read this.')).toEqual({
      type: 'note',
      tone: 'info',
      title: 'Good to know',
      text: 'Read this.',
    })
    expect(one('> [!faq] Is it free?\n> Yes.')).toEqual({
      type: 'question',
      question: 'Is it free?',
      answer: 'Yes.',
    })
    expect(one('> [!constructor]\n> x')).toMatchObject({ type: 'note', tone: 'info' })
    expect(one('> Read [this](https://a.example).')).toMatchObject({
      text: 'Read this (https://a.example).',
    })
    expect(one('> 1. a\n> 2. b')).toMatchObject({ type: 'quote', text: '1. a\n2. b' })
  })
})

// ------------------------------------------------------------------ limits

describe('too much of something', () => {
  const long = (length: number) => 'word '.repeat(length / 5).trim()
  const length = (blocks: Block[]) => JSON.stringify(blocks).match(/word/g)?.length ?? 0

  test.each([
    ['heading', `## ${long(400)}`, 80],
    ['text', long(12_000), 2_400],
    ['quote', `> ${long(900)}`, 180],
    ['note', `> [!NOTE]\n> **Title**\n>\n> ${long(900)}`, 180],
    ['question', `> [!QUESTION]\n> **Really?**\n>\n> ${long(2_000)}`, 400],
    ['code', `\`\`\`\n${`${long(50)}\n`.repeat(1_000)}\`\`\``, 10_000],
    ['caption', `![${long(500)}](media:3)`, 100],
    ['points', '- word\n'.repeat(120), 120],
    ['bold words', '**word** a '.repeat(150), 150],
  ])('a long %s is cut or becomes text, and every word is there', (_, text, words) => {
    const { blocks } = read(text)
    expect(blocksSchema.safeParse(blocks).error).toBeUndefined()
    expect(length(blocks)).toBe(words)
  })
  test('an emoji is never cut in half', () => {
    const { blocks } = read(`a${'😀'.repeat(4_000)}`)
    expect(JSON.stringify(blocks)).not.toMatch(/\\ud/)
  })
  test('more than 300 parts are too many, and it says where it stops', () => {
    const { blocks, problems } = read('a\n\n'.repeat(400))
    expect(blocks).toHaveLength(300)
    expect(problems).toEqual([{ kind: 'tooMany', line: 601 }])
    expect(kinds('a'.repeat(600_001))).toEqual(['tooBig'])
  })

  // A clock says little on a busy computer. So these ask that a text which takes the parser seconds or
  // minutes never gets to it. The others end by themselves, or the test runs out of time.
  test.each(
    Object.entries({
      quotes: '>'.repeat(20_000) + ' a',
      'quotes with spaces': '> '.repeat(5_000) + 'a',
      lists: Array.from({ length: 400 }, (_, level) => `${'  '.repeat(level)}- a`).join('\n'),
      'lists on one line': '- '.repeat(3_000) + 'a',
      brackets: '['.repeat(50_000),
      'brackets and links': '[a]('.repeat(20_000),
      stars: '*a '.repeat(30_000),
      'stars and lines': '*a_ '.repeat(30_000),
      code: Array.from({ length: 400 }, (_, index) => '`'.repeat(index + 1)).join(' '),
      'lines at the top': `---\n${'a: b\n'.repeat(20_000)}`,
      spaces: `a${' '.repeat(100_000)}b\n${'\n '.repeat(50_000)}`,
      'short lines': 'a\n'.repeat(32_000),
      underlines: 'a\n===\n'.repeat(53_000),
      'cells without a table': '|a\n'.repeat(106_000),
      'underlines with gaps': `${'a\n===\n'.repeat(900)}\n`.repeat(50),
    }),
  )('hostile %s never reach the parser', (_, text) => {
    expect(read(text)).toEqual({ blocks: [], problems: [{ kind: 'tooBig', line: 1 }] })
  })
  test.each(
    Object.entries({
      html: '<'.repeat(100_000),
      'html comments': '<!--'.repeat(20_000),
      table: `${'|a'.repeat(5_000)}|\n${'|-'.repeat(5_000)}|\n${'|b'.repeat(5_000)}|`,
      'one line at the top': `---\ntitle: ${' '.repeat(50_000)}x\n---\n`,
      'signs that mean nothing': '\0\u202e\ufeff\ud800\ufffe\uffff'.repeat(1_000),
    }),
  )(
    'hostile %s end, with blocks that we can save',
    (_, text) => {
      const { blocks } = read(text)
      expect(blocksSchema.safeParse(blocks).error).toBeUndefined()
      expect(JSON.stringify(blocks)).not.toMatch(/[\ufffe\uffff]/)
    },
    60_000,
  )
})

// ------------------------------------------------------------------ numbers of blocks

describe('the numbers of blocks', () => {
  const text = (id: number | undefined, words: string): Block => ({
    ...(id && { id }),
    type: 'text',
    text: say(words),
  })
  const ids = (blocks: Block[]) => blocks.map(({ id }) => id)

  test('stay with their words after a move, a change and a new part', () => {
    const before = [
      text(1, 'Make a new folder'),
      text(2, 'Open the editor now'),
      text(3, 'Same'),
      text(4, 'Same'),
    ]
    const after = [
      text(undefined, 'Something new here'),
      text(undefined, 'Open the good editor now'),
      text(undefined, 'Same'),
      text(undefined, 'Make a new folder'),
    ]
    expect(ids(keepIds(before, after))).toEqual([undefined, 2, 3, 1])
  })
  test('are never there twice', () => {
    const after = [text(1, 'Same words'), text(1, 'Same words'), text(9, 'Same words too')]
    expect(ids(keepIds([text(1, 'Same words')], after))).toEqual([1, undefined, undefined])
  })
  test('survive the way to Markdown and back', () => {
    const before = full.blocks.map((block, index) => ({ ...block, id: index + 1 }))
    expect(keepIds(before, read(toMarkdown({ blocks: before })).blocks)).toEqual(before)
  })
})

test('an empty title and summary show where they go', () => {
  const text = toMarkdown({ title: '', summary: '', link: '', blocks: [] })
  expect(text).toMatch(/^---\ntitle:\nsummary:\n---\n/)
  expect(fromMarkdown(text)).toMatchObject({ title: '', summary: '', problems: [] })
  expect(toMarkdown({ blocks: [] })).not.toContain('---')
})
