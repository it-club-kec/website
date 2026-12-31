import { Schema, type DOMOutputSpec, type Node, type NodeSpec } from 'prosemirror-model'
import { linkShape } from '@/lib/link-shape'
import { tones, type Tone } from '@/lib/markdown/notes'
import look from './writer.module.css'

/**
 * The shape of an article while somebody writes it: one row of blocks, the same as in `lib/blocks`.
 * A quote, a code, a note, a question and a picture are cards with fields, and a field is a line of
 * its own to type in.
 */

const block = {
  group: 'block',
  attrs: { id: { default: null } },
} satisfies NodeSpec
const idOf = (dom: HTMLElement) => ({ id: Number(dom.dataset.id) || null })
const withId = (node: Node, more: Record<string, string> = {}) => ({
  ...(node.attrs.id && { 'data-id': String(node.attrs.id) }),
  ...more,
})

function card(kind: string, content: string, attrs: string[] = []): NodeSpec {
  return {
    ...block,
    content,
    isolating: true,
    defining: true,
    attrs: {
      ...block.attrs,
      ...Object.fromEntries(attrs.map((name) => [name, { default: null }])),
    },
    parseDOM: [
      {
        tag: `div[data-card=${kind}]`,
        getAttrs: (dom) => ({
          ...idOf(dom),
          ...Object.fromEntries(attrs.map((name) => [name, readAttr(name, dom.dataset[name])])),
        }),
      },
    ],
    toDOM: (node): DOMOutputSpec => [
      'div',
      withId(node, {
        'data-card': kind,
        class: `${look.card} ${look[kind] ?? ''}`,
        ...Object.fromEntries(
          attrs.flatMap((name) =>
            node.attrs[name] ? [[`data-${name.toLowerCase()}`, String(node.attrs[name])]] : [],
          ),
        ),
      }),
      0,
    ],
  }
}
function readAttr(name: string, value = '') {
  if (name === 'tone') return Object.hasOwn(tones, value) ? value : 'info'
  return Number(value) || null
}

type Field = { hint: string; hasLines?: boolean; isCode?: boolean }
/** What stands in an empty field. With `hasLines` Enter makes a new line in it. */
export const fields = {
  quoteText: { hint: 'What they said', hasLines: true },
  quoteName: { hint: 'Who said it (optional)' },
  quoteAbout: { hint: 'About them, like “Organizer” (optional)' },
  codeTitle: { hint: 'Name of the file, or “Terminal” (optional)' },
  codeText: { hint: 'Your code', hasLines: true, isCode: true },
  noteTitle: { hint: 'Title' },
  noteText: { hint: 'What people should know', hasLines: true },
  questionText: { hint: 'The question' },
  answerText: { hint: 'The answer', hasLines: true },
  caption: { hint: 'Words below the picture (optional)' },
} as const satisfies Record<string, Field>
export type FieldName = keyof typeof fields
export const fieldOf = (node: Node): Field | undefined =>
  Object.hasOwn(fields, node.type.name) ? fields[node.type.name as FieldName] : undefined

const field = (name: string, { isCode }: Field): NodeSpec => ({
  content: 'text*',
  marks: '',
  whitespace: 'pre',
  isolating: true,
  defining: true,
  code: isCode,
  parseDOM: [{ tag: `div[data-field-of=${name}]`, preserveWhitespace: 'full' }],
  toDOM: () => [
    'div',
    { 'data-field-of': name, class: look[name] ?? '', ...(isCode && { spellcheck: 'false' }) },
    0,
  ],
})

const line = { whitespace: 'pre', content: 'text*' } satisfies NodeSpec
const mark = (tag: string, others: string[] = []) => ({
  parseDOM: [tag, ...others].map((one) => ({ tag: one })),
  toDOM: (): DOMOutputSpec => [tag, 0],
})

export const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: {
      ...block,
      ...line,
      parseDOM: [{ tag: 'p', getAttrs: idOf }],
      toDOM: (node) => ['p', withId(node), 0],
    },
    heading: {
      ...block,
      ...line,
      marks: '',
      defining: true,
      parseDOM: [{ tag: 'h2', getAttrs: idOf }],
      toDOM: (node) => ['h2', withId(node), 0],
    },
    list: {
      ...block,
      content: 'point+',
      attrs: { ...block.attrs, ordered: { default: false } },
      parseDOM: [
        { tag: 'ul', getAttrs: idOf },
        { tag: 'ol', getAttrs: (dom) => ({ ...idOf(dom), ordered: true }) },
      ],
      toDOM: (node) => [node.attrs.ordered ? 'ol' : 'ul', withId(node), 0],
    },
    point: { ...line, parseDOM: [{ tag: 'li' }], toDOM: () => ['li', 0] },
    quote: card('quote', 'quoteText quoteName quoteAbout'),
    code: card('code', 'codeTitle codeText'),
    note: card('note', 'noteTitle noteText', ['tone']),
    question: card('question', 'questionText answerText'),
    image: card('image', 'caption', ['media']),
    ...Object.fromEntries(Object.entries(fields).map(([name, one]) => [name, field(name, one)])),
    text: {},
  },
  marks: {
    link: {
      attrs: { href: {} },
      inclusive: false,
      parseDOM: [
        {
          tag: 'a[href]',
          getAttrs: (dom) => {
            const href = dom.getAttribute('href') ?? ''
            return linkShape.test(href) && href.length <= 500 && { href }
          },
        },
      ],
      toDOM: ({ attrs }) => ['a', { href: String(attrs.href), rel: 'noreferrer' }, 0],
    },
    bold: mark('strong', ['b']),
    italic: mark('em', ['i']),
    mono: { ...mark('code'), inclusive: false },
  },
})

type BlockName =
  'paragraph' | 'heading' | 'list' | 'point' | 'quote' | 'code' | 'note' | 'question' | 'image'
export type NodeName = BlockName | FieldName
export const nodes = schema.nodes as unknown as Record<NodeName, (typeof schema.nodes)[string]>
export const marks = schema.marks
/** `mono` is code between other words. The name `code` belongs to the block. */
export type MarkName = 'bold' | 'italic' | 'mono' | 'link'
export type { Tone }
