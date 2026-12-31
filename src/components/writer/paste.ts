import type { Node } from 'prosemirror-model'
import type { EditorState, Transaction } from 'prosemirror-state'
import type { EditorView } from 'prosemirror-view'
import type { Block } from '@/lib/blocks'
import type { Problem } from '@/lib/markdown/article'
import { linkShape } from '@/lib/link-shape'
import { oneLine } from '@/lib/markdown/spans'
import { insert, isInText } from './commands'
import { toNode } from './convert'
import { fromHtml } from './from-html'
import { fieldOf, marks, nodes, schema } from './schema'

export type Markdown = typeof import('@/lib/markdown')

const looksLikeMarkdown = (text: string) =>
  /^ {0,3}(#{1,6} |[-*+] |\d+[.)] |> |```|~~~)/m.test(text) ||
  /\*\*[^*\s]|\]\((https:|\/|media:)|`[^`\n]+`/.test(text) ||
  /https:\/\/\S/.test(text)

/** Lines without any signs. An empty line begins a new part. */
const fromLines = (text: string): Block[] =>
  text
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .filter((part) => part.trim())
    .map((part) => ({ type: 'text', text: [{ text: part }] }))

/** An empty place stands where a picture of another site was. */
export function withPlaces(blocks: Block[], problems: Problem[]): Node[] {
  const made = blocks.map(toNode)
  const places = problems.filter(({ kind, at }) => kind === 'picture' && at !== undefined)
  for (const { at, detail = '' } of places.toReversed()) {
    const words = detail && !/^(https?|data|file):/.test(detail) ? detail.slice(0, 200) : ''
    const caption = nodes.caption.create(null, words ? schema.text(words) : null)
    made.splice(at!, 0, nodes.image.create(null, caption))
  }
  return made
}

const isPicture = ({ type }: File) => /^image\/(jpeg|png|webp)$/.test(type)
const isMarkdownFile = ({ name, type }: File) =>
  /\.(md|markdown)$/i.test(name) || type === 'text/markdown'

export type Pasted = {
  onPictures: (files: File[]) => void
  onFile: (file: File) => void
  onProblems: (problems: Problem[]) => void
  markdown: () => Markdown | undefined
}

/** True when it took what was pasted or dropped. Parts of our own text go the normal way. */
export function take(view: EditorView, data: DataTransfer | null, on: Pasted): boolean {
  if (!data) return false
  const [html, text] = [data.getData('text/html'), data.getData('text/plain')]
  const files = [...data.files]
  const file = files.find(isMarkdownFile)
  if (file) {
    on.onFile(file)
    return true
  }
  // Word sends a picture of the text along with the text.
  const pictures = files.filter(isPicture)
  if (pictures.length > 0 && !text.trim()) {
    on.onPictures(pictures)
    return true
  }
  if (!html && !text) return files.length > 0
  const { state } = view
  const field = fieldOf(state.selection.$from.parent)
  if (field || state.selection.$from.parent.type === nodes.heading) {
    const lines = text.replace(/\r\n?/g, '\n')
    view.dispatch(state.tr.insertText(field?.hasLines ? lines : oneLine(lines)).scrollIntoView())
    return true
  }
  if (html.includes('data-pm-slice')) return false
  if (linkShape.test(text.trim()) && !state.selection.empty && isInText(state)) {
    const { from, to } = state.selection
    view.dispatch(state.tr.addMark(from, to, marks.link!.create({ href: text.trim() })))
    return true
  }
  const found = read(html, text, data.types.includes('vscode-editor-data'), on.markdown())
  if (found.blocks.length > 0 || found.problems.length > 0) {
    const parts = withPlaces(found.blocks, found.problems)
    if (parts.length > 0) view.dispatch(insertAll(state, parts))
  }
  on.onProblems(found.problems)
  return true
}

function read(html: string, text: string, isCode: boolean, markdown?: Markdown) {
  if (html && !isCode) {
    const found = fromHtml(html)
    if (found.blocks.length > 0 || found.problems.length > 0) return found
  }
  return markdown && looksLikeMarkdown(text)
    ? markdown.fromMarkdown(text, { hasTitle: false })
    : { blocks: fromLines(text), problems: [] as Problem[] }
}

const insertAll = (state: EditorState, parts: Node[]): Transaction =>
  insert(state, parts).setMeta('paste', true)
