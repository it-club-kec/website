import { AllSelection, EditorState, TextSelection } from 'prosemirror-state'
import { undo } from 'prosemirror-history'
import { EditorView } from 'prosemirror-view'
import { expect, test } from 'vitest'
import { blocksSchema, type Block } from '@/lib/blocks'
import { addBlock, insert, linkRange, move, moveBy, remove, setLink, toAddress } from './commands'
import { toBlocks, toDoc, toJson } from './convert'
import { fromHtml } from './from-html'
import { addMenu, allPlugins, withoutKnownIds } from './plugins'

const text = (id: number, words: string): Block => ({ id, type: 'text', text: [{ text: words }] })
const heading = (id: number, words: string): Block => ({ id, type: 'heading', text: words })

function open(blocks: Block[], steps = false) {
  const view = new EditorView(document.createElement('div'), {
    state: EditorState.create({
      doc: toDoc(blocks),
      plugins: allPlugins({ steps, askForLink: () => true }),
    }),
  })
  const at = (words: string, end = true) => {
    let found = -1
    view.state.doc.descendants((node, pos) => {
      if (found < 0 && node.isText && node.text!.includes(words)) {
        found = pos + node.text!.indexOf(words) + (end ? words.length : 0)
      }
    })
    expect(found).toBeGreaterThan(-1)
    return found
  }
  const go = (pos: number, to = pos) =>
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos, to)))
  return {
    view,
    go,
    at,
    after: (words: string) => go(at(words)),
    before: (words: string) => go(at(words, false)),
    end: () => go(view.state.doc.content.size - 1),
    type(words: string) {
      for (const sign of words) {
        const { from, to } = view.state.selection
        const plain = () => view.state.tr.insertText(sign, from, to)
        if (!view.someProp('handleTextInput', (handle) => handle(view, from, to, sign, plain))) {
          view.dispatch(plain())
        }
      }
    },
    press(key: string, more: KeyboardEventInit = {}) {
      const event = new KeyboardEvent('keydown', { key, ...more })
      return Boolean(view.someProp('handleKeyDown', (handle) => handle(view, event)))
    },
    blocks: () => toBlocks(view.state.doc),
    ids: () => toBlocks(view.state.doc).map(({ id }) => id),
    bare: () => toBlocks(view.state.doc).map((block) => ({ ...block, id: undefined })),
  }
}

const all: Block[] = [
  heading(1, 'First'),
  {
    id: 2,
    type: 'text',
    text: [{ text: 'Hello ' }, { text: 'you', bold: true, link: '/join' }, { text: '\nnew line' }],
  },
  { id: 3, type: 'list', ordered: true, items: [[{ text: 'one' }], [{ text: 'ls', code: true }]] },
  { id: 4, type: 'quote', text: 'Read it.\nTwice.', name: 'A', about: 'B' },
  { id: 5, type: 'code', title: '', code: '  a\n\n b\n' },
  { id: 6, type: 'image', mediaId: 7, caption: 'Our lab' },
  { id: 7, type: 'note', tone: 'danger', title: 'Stop', text: 'No.' },
  { id: 8, type: 'question', question: 'Why?', answer: 'So.' },
]

test('every block goes in and comes out as it was', () => {
  const doc = toDoc(all)
  expect(toBlocks(doc)).toEqual(all)
  expect(JSON.parse(toJson(doc))).toEqual(all)
  doc.check()
})

test('signs at the start of a line and around words', () => {
  const page = open([])
  page.type('## Start')
  page.press('Enter')
  page.type('Say **hi** and *you* with `ls` or [us](/join) now')
  page.press('Enter')
  page.type('- one')
  page.press('Enter')
  page.type('two')
  page.press('Enter')
  page.press('Enter')
  page.type('1. first')
  page.press('Enter')
  page.press('Enter')
  page.type('> Read it')
  expect(page.bare()).toEqual([
    { type: 'heading', text: 'Start' },
    {
      type: 'text',
      text: [
        { text: 'Say ' },
        { text: 'hi', bold: true },
        { text: ' and ' },
        { text: 'you', italic: true },
        { text: ' with ' },
        { text: 'ls', code: true },
        { text: ' or ' },
        { text: 'us', link: '/join' },
        { text: ' now' },
      ],
    },
    { type: 'list', ordered: false, items: [[{ text: 'one' }], [{ text: 'two' }]] },
    { type: 'list', ordered: true, items: [[{ text: 'first' }]] },
    { type: 'quote', text: 'Read it', name: '', about: '' },
  ])
  expect(new Set(page.ids()).size).toBe(5)
})

test('a typed address becomes a link', () => {
  const page = open([])
  page.type('See https://example.com/a. And https://b.example now')
  expect(page.bare()).toEqual([
    {
      type: 'text',
      text: [
        { text: 'See ' },
        { text: 'https://example.com/a', link: 'https://example.com/a' },
        { text: '. And ' },
        { text: 'https://b.example', link: 'https://b.example' },
        { text: ' now' },
      ],
    },
  ])
})

test('three backticks open code, where signs are only signs', () => {
  const page = open([])
  page.type('```## **a**')
  page.press('Enter')
  page.type('- b')
  expect(page.bare()).toEqual([{ type: 'code', title: '', code: '## **a**\n- b' }])
  page.press('Enter')
  page.press('Enter')
  page.press('Enter')
  page.type('out')
  expect(page.bare()).toEqual([
    { type: 'code', title: '', code: '## **a**\n- b' },
    { type: 'text', text: [{ text: 'out' }] },
  ])
})

test('Backspace right after a sign gives the sign back', () => {
  const page = open([])
  page.type('- ')
  page.press('Backspace')
  page.type('x')
  expect(page.bare()).toEqual([{ type: 'text', text: [{ text: '- x' }] }])
})

test('the words keep the number of their block, and nothing has the same number twice', () => {
  const page = open([text(1, 'one two'), text(2, 'three')])
  page.after('one')
  page.press('Enter')
  expect(page.ids()).toEqual([1, expect.any(Number), 2])
  page.press('Backspace')
  expect(page.ids()).toEqual([1, 2])
  page.before('three')
  page.press('Enter')
  page.go(page.view.state.selection.from - 2)
  page.type('new')
  expect(page.blocks().find(({ id }) => id === 2)).toEqual(text(2, 'three'))
  expect(new Set(page.ids()).size).toBe(3)
})

test('a copy gets a new number, and what was cut keeps its own', () => {
  const page = open([text(1, 'one'), text(2, 'two')])
  const slice = page.view.state.doc.slice(0, 5)
  expect(withoutKnownIds(slice, page.view.state.doc).content.child(0).attrs.id).toBeNull()
  page.view.dispatch(remove(page.view.state, 0, false))
  expect(withoutKnownIds(slice, page.view.state.doc).content.child(0).attrs.id).toBe(1)
})

test('a list becomes lines again, point by point', () => {
  const list: Block = {
    id: 5,
    type: 'list',
    ordered: false,
    items: ['a', 'b', 'c'].map((one) => [{ text: one }]),
  }
  const page = open([list])
  page.before('b')
  page.press('Backspace')
  expect(page.blocks()).toEqual([
    { ...list, items: [[{ text: 'a' }]] },
    { id: expect.any(Number), type: 'text', text: [{ text: 'b' }] },
    { ...list, id: expect.any(Number), items: [[{ text: 'c' }]] },
  ])
  const first = open([list])
  first.before('a')
  first.press('Backspace')
  expect(first.blocks()[0]).toEqual(text(5, 'a'))
  expect(new Set(first.ids()).size).toBe(2)
})

test('Backspace at the start of a line never destroys what stands above', () => {
  for (const above of all) {
    const page = open([above, text(20, 'below')])
    page.before('below')
    page.press('Backspace')
    page.view.state.doc.check()
    const words = JSON.stringify(page.blocks())
    expect(words).toContain('below')
    expect(page.blocks()[0]).toMatchObject({ id: above.id, type: above.type })
  }
})

test('Enter goes through the fields of a card and out of it', () => {
  const page = open([])
  page.type('> Words')
  page.press('Enter')
  page.press('Enter')
  page.type('more')
  expect(page.bare()).toEqual([{ type: 'quote', text: 'Words\n\nmore', name: '', about: '' }])
  page.view.dispatch(addBlock(page.view.state.tr, 'question'))
  page.type('Why?')
  page.press('Enter')
  page.type('So.')
  page.press('Enter')
  page.press('Enter')
  page.type('After')
  expect(page.bare().slice(1)).toEqual([
    { type: 'question', question: 'Why?', answer: 'So.' },
    { type: 'text', text: [{ text: 'After' }] },
  ])
})

test('a note without a title gets the title of its kind', () => {
  const page = open([])
  page.view.dispatch(addBlock(page.view.state.tr, 'note'))
  page.press('Enter')
  page.type('Save often.')
  expect(page.bare()).toEqual([
    { type: 'note', tone: 'info', title: 'Good to know', text: 'Save often.' },
  ])
})

test('a step moves with everything below it, and undo brings it back', () => {
  const page = open(
    [heading(1, 'A'), text(2, 'a'), heading(3, 'B'), text(4, 'b'), text(5, 'c')],
    true,
  )
  page.view.dispatch(moveBy(page.view.state, 2, -1, true)!)
  expect(page.ids()).toEqual([3, 4, 5, 1, 2])
  undo(page.view.state, page.view.dispatch)
  expect(page.ids()).toEqual([1, 2, 3, 4, 5])
  page.view.dispatch(moveBy(page.view.state, 1, 1, true)!)
  expect(page.ids()).toEqual([1, 3, 2, 4, 5])
  expect(move(page.view.state, 0, 1, true)).toBeNull()
  page.after('b')
  page.press('ArrowUp', { altKey: true, shiftKey: true })
  expect(page.ids()).toEqual([1, 3, 4, 2, 5])
  page.type('!')
  expect(page.blocks()[2]).toEqual(text(4, 'b!'))
})

test('everything can be deleted at once', () => {
  const page = open(all)
  page.view.dispatch(page.view.state.tr.setSelection(new AllSelection(page.view.state.doc)))
  page.press('Backspace')
  expect(page.blocks()).toEqual([])
  page.type('new')
  expect(page.bare()).toEqual([{ type: 'text', text: [{ text: 'new' }] }])
})

test('the list opens after "/" in an empty line only', () => {
  const page = open([text(1, 'one')])
  const now = () => addMenu.getState(page.view.state)
  page.after('one')
  page.type('/')
  expect(now()).toBeNull()
  page.press('Enter')
  page.type('/')
  expect(now()).toMatchObject({ query: '', isTyped: true })
  page.type('qu')
  expect(now()).toMatchObject({ query: 'qu' })
  page.view.dispatch(page.view.state.tr.setMeta(addMenu, 'close'))
  page.type('o')
  expect(now()).toBeNull()
})

test('links: the whole link is found from inside it, and only good addresses are taken', () => {
  const page = open([
    {
      id: 1,
      type: 'text',
      text: [
        { text: 'a ' },
        { text: 'big', bold: true, link: '/x' },
        { text: ' link', link: '/x' },
        { text: ' b' },
      ],
    },
  ])
  page.go(page.at('big') - 1)
  const range = linkRange(page.view.state)!
  expect(page.view.state.doc.textBetween(range.from, range.to)).toBe('big link')
  expect(range.href).toBe('/x')
  page.view.dispatch(setLink(page.view.state, range, null))
  expect(JSON.stringify(page.blocks())).not.toContain('/x')
  expect(toAddress('example.com/a')).toBe('https://example.com/a')
  expect(toAddress('http://example.com')).toBe('https://example.com')
  expect(toAddress('you@example.com')).toBe('mailto:you@example.com')
  expect(toAddress('javascript:alert(1)')).toBeNull()
  expect(toAddress('//evil.example')).toBeNull()
})

test('pasted parts land at the cursor, and undo takes all of them away', () => {
  const page = open([text(1, 'one two')])
  page.after('one')
  page.type('!')
  page.view.dispatch(insert(page.view.state, [heading(1, 'H'), text(9, 'p')]))
  expect(page.blocks().map((block) => ('text' in block ? block.text : ''))).toEqual([
    [{ text: 'one!' }],
    'H',
    [{ text: 'p' }],
    [{ text: 'two' }],
  ])
  expect(new Set(page.ids()).size).toBe(4)
  undo(page.view.state, page.view.dispatch)
  expect(page.blocks()).toEqual([text(1, 'one! two')])
  page.view.dispatch(insert(page.view.state, [text(9, 'in')]))
  expect(page.blocks()).toHaveLength(1)
})

// ------------------------------------------------------------------ pasted HTML

const docs = `<meta charset='utf-8'><b style="font-weight:normal;" id="docs-internal-guid-1"><h1 dir="ltr"><span style="font-weight:400;">Big title</span></h1><p dir="ltr"><span style="font-weight:400;">Some </span><span style="font-weight:700;">bold</span><span style="font-style:italic;"> slanted</span> <a href="https://www.google.com/url?q=https://example.com/a&amp;sa=D"><span>link</span></a></p><br><ul><li dir="ltr"><p><span>One</span></p></li><ul><li><p><span>Inside</span></p></li></ul><li><p><span>Two</span></p></li></ul><img src="https://lh7.googleusercontent.com/x" alt="Lab"></b>`
const word = `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><style>p.MsoNormal{margin:0}</style></head><body><!--StartFragment--><h2>Steps<o:p></o:p></h2><p class=MsoNormal>Some <b>bold</b>
words<o:p></o:p></p><p class=MsoListParagraphCxSpFirst style='text-indent:-.25in;mso-list:l0 level1 lfo1'><![if !supportLists]><span style='font-family:Symbol;mso-list:Ignore'>·<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;</span></span><![endif]>One</p><p class=MsoListParagraphCxSpLast style='mso-list:l0 level1 lfo1'><span style='mso-list:Ignore'>·</span>Two</p><p class=MsoListParagraph style='mso-list:l1 level1 lfo2'><span style='mso-list:Ignore'>1.<span>&nbsp;</span></span>First</p><!--EndFragment--></body></html>`

test('Google Docs keeps its words, looks, links and lists', () => {
  const { blocks, problems } = fromHtml(docs)
  expect(blocks).toEqual([
    { type: 'heading', text: 'Big title' },
    {
      type: 'text',
      text: [
        { text: 'Some ' },
        { text: 'bold', bold: true },
        { text: ' ' },
        { text: 'slanted', italic: true },
        { text: ' ' },
        { text: 'link', link: 'https://example.com/a' },
      ],
    },
    {
      type: 'list',
      ordered: false,
      items: [[{ text: 'One' }], [{ text: 'Inside' }], [{ text: 'Two' }]],
    },
  ])
  expect(problems.map(({ kind, detail }) => [kind, detail])).toEqual([
    ['nested', undefined],
    ['picture', 'Lab'],
  ])
})

test('Word keeps its lists, which are only lines there', () => {
  const { blocks, problems } = fromHtml(word)
  expect(blocks).toEqual([
    { type: 'heading', text: 'Steps' },
    { type: 'text', text: [{ text: 'Some ' }, { text: 'bold', bold: true }, { text: ' words' }] },
    { type: 'list', ordered: false, items: [[{ text: 'One' }], [{ text: 'Two' }]] },
    { type: 'list', ordered: true, items: [[{ text: 'First' }]] },
  ])
  expect(problems).toEqual([])
})

test('a website keeps code and quotes, and nothing that could do harm', () => {
  const { blocks, problems } = fromHtml(
    `<div><div>Loose <code>npm i</code></div><pre><code class="language-js">a\n  b</code></pre>
     <blockquote><p>Wise</p></blockquote><script>alert(1)</script>
     <p onclick="x()">Bad <a href="javascript:alert(1)">link</a><br><br>New part</p>
     <table><tr><td>only a frame</td></tr></table></div>${'<div>'.repeat(3_000)}deep`,
  )
  expect(blocksSchema.safeParse(blocks).error).toBeUndefined()
  expect(blocks).toMatchObject([
    { type: 'text', text: [{ text: 'Loose ' }, { text: 'npm i', code: true }] },
    { type: 'code', title: 'js', code: 'a\n  b' },
    { type: 'quote', text: 'Wise' },
    { type: 'text', text: [{ text: 'Bad link' }] },
    { type: 'text', text: [{ text: 'New part' }] },
    { type: 'text', text: [{ text: 'only a frame' }] },
    { type: 'text', text: [{ text: 'deep' }] },
  ])
  expect(problems.map(({ kind }) => kind)).toEqual(['link'])
})
