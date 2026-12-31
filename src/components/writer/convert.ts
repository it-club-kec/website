import type { Node } from 'prosemirror-model'
import type { Block, RichText } from '@/lib/blocks'
import { tones, type Tone } from '@/lib/markdown/notes'
import { tidyBlock } from '@/lib/markdown/tidy'
import { marks, nodes, schema } from './schema'

/** Any number that no other block of the text has. */
export const newId = () => 1 + Math.floor(Math.random() * 2 ** 48)

const words = (text: string) => (text ? schema.text(text) : null)
const rich = (text: RichText) =>
  text
    .filter((span) => span.text)
    .map((span) =>
      schema.text(span.text, [
        ...(span.link ? [marks.link!.create({ href: span.link })] : []),
        ...(span.bold ? [marks.bold!.create()] : []),
        ...(span.italic ? [marks.italic!.create()] : []),
        ...(span.code ? [marks.mono!.create()] : []),
      ]),
    )

export function toNode(block: Block): Node {
  const id = { id: block.id ?? null }
  switch (block.type) {
    case 'text':
      return nodes.paragraph.create(id, rich(block.text))
    case 'heading':
      return nodes.heading.create(id, words(block.text))
    case 'list':
      return nodes.list.create(
        { ...id, ordered: block.ordered },
        block.items.map((item) => nodes.point.create(null, rich(item))),
      )
    case 'quote':
      return nodes.quote.create(id, [
        nodes.quoteText.create(null, words(block.text)),
        nodes.quoteName.create(null, words(block.name)),
        nodes.quoteAbout.create(null, words(block.about)),
      ])
    case 'code':
      return nodes.code.create(id, [
        nodes.codeTitle.create(null, words(block.title)),
        nodes.codeText.create(null, words(block.code)),
      ])
    case 'note':
      return nodes.note.create({ ...id, tone: block.tone }, [
        nodes.noteTitle.create(null, words(block.title)),
        nodes.noteText.create(null, words(block.text)),
      ])
    case 'question':
      return nodes.question.create(id, [
        nodes.questionText.create(null, words(block.question)),
        nodes.answerText.create(null, words(block.answer)),
      ])
    case 'image':
      return nodes.image.create({ ...id, media: block.mediaId }, [
        nodes.caption.create(null, words(block.caption)),
      ])
  }
}

/**
 * Always ends with a line to type on. Every block has its number from the start: one that came while
 * somebody types would draw the line again, and break Nepali letters that are being put together.
 */
export function toDoc(blocks: Block[]): Node {
  const all = blocks.map((block) => toNode({ ...block, id: block.id ?? newId() }))
  if (all.at(-1)?.type !== nodes.paragraph) all.push(nodes.paragraph.create({ id: newId() }))
  return schema.node('doc', null, all)
}

const spans = (node: Node): RichText =>
  node.children.map((one) => {
    const found = Object.fromEntries(
      one.marks.map(({ type, attrs }) => [
        type.name === 'mono' ? 'code' : type.name,
        attrs.href ?? true,
      ]),
    )
    return { text: one.text ?? '', ...found }
  })

function read(node: Node): Block | null {
  const id = node.attrs.id ? { id: node.attrs.id as number } : {}
  const part = (at: number) => node.child(at).textContent
  const isEmpty = !node.textContent.trim()
  switch (node.type) {
    case nodes.paragraph:
      return { ...id, type: 'text', text: spans(node) }
    case nodes.heading:
      return isEmpty ? null : { ...id, type: 'heading', text: node.textContent }
    case nodes.list:
      return {
        ...id,
        type: 'list',
        ordered: Boolean(node.attrs.ordered),
        items: node.children.map(spans),
      }
    case nodes.image:
      return node.attrs.media
        ? { ...id, type: 'image', mediaId: node.attrs.media as number, caption: part(0) }
        : // Words wait as text until there is a picture, so nobody loses them.
          isEmpty
          ? null
          : { ...id, type: 'text', text: [{ text: part(0) }] }
  }
  if (isEmpty) return null
  switch (node.type) {
    case nodes.quote:
      return { ...id, type: 'quote', text: part(0), name: part(1), about: part(2) }
    case nodes.code:
      return { ...id, type: 'code', title: part(0), code: part(1) }
    case nodes.note: {
      const tone = (node.attrs.tone ?? 'info') as Tone
      return {
        ...id,
        type: 'note',
        tone,
        title: part(0).trim() || tones[tone].title,
        text: part(1),
      }
    }
    default:
      return { ...id, type: 'question', question: part(0), answer: part(1) }
  }
}

const known = new WeakMap<Node, { block: Block | null; json: string }>()

/** A node never changes, it is replaced. So a letter in one block costs no work for the others. */
function remember(node: Node) {
  let found = known.get(node)
  if (!found) {
    const block = read(node)
    const tidy = block && tidyBlock(block)
    found = { block: tidy, json: JSON.stringify(tidy) }
    known.set(node, found)
  }
  return found
}

/** Null when nothing is filled in, so an empty block never stops anybody from saving. */
export const toBlock = (node: Node) => remember(node).block
export const toBlocks = (doc: Node) => doc.children.flatMap((node) => toBlock(node) ?? [])
/** The same as `JSON.stringify(toBlocks(doc))`, but fast for a long text. */
export const toJson = (doc: Node) =>
  `[${doc.children
    .map(remember)
    .flatMap(({ block, json }) => (block ? [json] : []))
    .join(',')}]`
