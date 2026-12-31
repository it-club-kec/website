import type { Node, ResolvedPos } from 'prosemirror-model'
import {
  AllSelection,
  Selection,
  TextSelection,
  type Command,
  type EditorState,
  type Transaction,
} from 'prosemirror-state'
import { joinBackward, selectAll, splitBlock, toggleMark } from 'prosemirror-commands'
import { closeHistory } from 'prosemirror-history'
import type { Block } from '@/lib/blocks'
import { linkShape } from '@/lib/link-shape'
import { newId, toNode } from './convert'
import { fieldOf, marks, nodes } from './schema'

export type Kind = 'heading' | 'list' | 'numbers' | 'image' | 'code' | 'quote' | 'note' | 'question'

export const isEmpty = (node: Node) => !node.textContent && !node.attrs.media

/** The block with the cursor: its place in the row and in the text. */
export function blockAt($at: ResolvedPos) {
  const index = Math.min($at.index(0), $at.doc.childCount - 1)
  return { index, node: $at.doc.child(index), from: $at.posAtIndex(index, 0) }
}
export const startOf = (doc: Node, index: number) => {
  let at = 0
  for (let one = 0; one < index; one++) at += doc.child(one).nodeSize
  return at
}

export const cursor = (tr: Transaction, at: number, side: 1 | -1 = 1) =>
  tr.setSelection(Selection.near(tr.doc.resolve(at), side)).scrollIntoView()

function emptyBlock(kind: Kind, id: number | null): Node {
  const made = { id: id ?? newId() }
  switch (kind) {
    case 'heading':
      return nodes.heading.create(made)
    case 'list':
    case 'numbers':
      return nodes.list.create({ ...made, ordered: kind === 'numbers' }, nodes.point.create())
    case 'note':
      return nodes.note.createAndFill({ ...made, tone: 'info' })!
    default:
      return nodes[kind].createAndFill(made)!
  }
}

/** Heading and lists take the words of the line along. The others stand below it. */
function turned(node: Node, kind: Kind): Node | null {
  const isLine = node.type === nodes.paragraph || node.type === nodes.heading
  if (kind === 'heading' && isLine) {
    return nodes.heading.create({ id: node.attrs.id }, plain(node))
  }
  if (kind !== 'list' && kind !== 'numbers') return null
  const attrs = { id: node.attrs.id, ordered: kind === 'numbers' }
  if (isLine) return nodes.list.create(attrs, nodes.point.create(null, node.content))
  return node.type === nodes.list ? nodes.list.create(attrs, node.content) : null
}
const plain = (node: Node) =>
  node.textContent ? node.type.schema.text(node.textContent.replace(/\s*\n\s*/g, ' ')) : null

/** Adds a block at the cursor, instead of an empty line or below the block. */
export function addBlock(tr: Transaction, kind: Kind): Transaction {
  const { node, from } = blockAt(tr.selection.$from)
  const instead = node.type === nodes.paragraph && isEmpty(node)
  const next = instead ? emptyBlock(kind, node.attrs.id as number) : turned(node, kind)
  if (!next) {
    const made = emptyBlock(kind, null)
    const at = from + node.nodeSize
    return cursor(tr.insert(at, made), firstField(made, at))
  }
  const inside = tr.selection.from - from
  tr.replaceWith(from, from + node.nodeSize, next)
  return cursor(
    tr,
    instead ? firstField(next, from) : from + inside + next.nodeSize - node.nodeSize,
  )
}
export const add =
  (kind: Kind): Command =>
  (state, dispatch) => {
    dispatch?.(addBlock(state.tr, kind))
    return true
  }
/** Code starts in the code and not in its title. */
const firstField = (node: Node, from: number) =>
  node.type === nodes.code ? from + 1 + node.child(0).nodeSize + 1 : from + 1

/** An empty line below the block, or above it, with the cursor in it. */
export function addLine(state: EditorState, index: number, above = false) {
  const { doc, tr } = state
  const at = startOf(doc, above ? index : index + 1)
  return cursor(tr.insert(at, nodes.paragraph.create({ id: newId() })), at + 1)
}

// ------------------------------------------------------------------ Enter and Backspace

function toLine(state: EditorState, node: Node, from: number) {
  const line = nodes.paragraph.create({ id: node.attrs.id }, node.content)
  return state.tr.replaceWith(from, from + node.nodeSize, line)
}

/** Takes one point out of its list. What stands below it becomes a list of its own. */
function leaveList(state: EditorState): Transaction {
  const { $from } = state.selection
  const { node: list, from } = blockAt($from)
  const at = $from.index(1)
  const [before, after] = [list.children.slice(0, at), list.children.slice(at + 1)]
  const words = list.child(at).content
  // The number of the list stays with the most of its words.
  const heir = before.length ? 'before' : words.size ? 'line' : 'after'
  const idFor = (part: string) => (part === heir ? list.attrs.id : newId())
  const listOf = (part: string, points: Node[]) =>
    points.length ? [nodes.list.create({ ...list.attrs, id: idFor(part) }, points)] : []
  const above = listOf('before', before)
  const line = nodes.paragraph.create({ id: idFor('line') }, words)
  const tr = state.tr.replaceWith(from, from + list.nodeSize, [
    ...above,
    line,
    ...listOf('after', after),
  ])
  return cursor(tr, from + (above[0]?.nodeSize ?? 0) + 1)
}

export const enter: Command = (state, dispatch, view) => {
  const { $from, $to, empty } = state.selection
  const line = $from.parent
  const known = fieldOf(line)
  if (known) {
    if (!$from.sameParent($to)) return true
    const { index, node } = blockAt($from)
    const isLast = $from.index(1) === node.childCount - 1
    const gap = known.isCode ? '\n\n' : '\n'
    const leaves =
      isLast && empty && $from.parentOffset === line.content.size && line.textContent.endsWith(gap)
    if (known.hasLines && !leaves) {
      dispatch?.(state.tr.insertText('\n').scrollIntoView())
      return true
    }
    if (isLast) {
      const without = known.hasLines ? state.tr.delete($from.pos - gap.length, $from.pos) : state.tr
      const at = startOf(without.doc, index + 1)
      const next = without.doc.maybeChild(index + 1)
      if (!(next?.type === nodes.paragraph && isEmpty(next))) {
        without.insert(at, nodes.paragraph.create({ id: newId() }))
      }
      dispatch?.(cursor(without, at + 1))
    } else dispatch?.(cursor(state.tr, $from.after() + 1))
    return true
  }
  if (line.type === nodes.point && empty && !line.content.size) {
    dispatch?.(leaveList(state))
    return true
  }
  if (
    line.type === nodes.heading &&
    empty &&
    $from.parentOffset === line.content.size &&
    line.content.size
  ) {
    dispatch?.(addLine(state, blockAt($from).index))
    return true
  }
  return splitBlock(state, dispatch, view)
}

/** A new line in the same part. */
export const newLine: Command = (state, dispatch) => {
  const { parent } = state.selection.$from
  if (!parent.isTextblock || parent.type === nodes.heading) return false
  if (fieldOf(parent) && !fieldOf(parent)!.hasLines) return enter(state, dispatch)
  dispatch?.(state.tr.insertText('\n').scrollIntoView())
  return true
}

export const backspace: Command = (state, dispatch, view) => {
  const { $from, empty } = state.selection
  if (!empty || $from.parentOffset > 0 || !$from.parent.isTextblock) return false
  const { index, node, from } = blockAt($from)
  const line = $from.parent
  if (line.type === nodes.point) {
    dispatch?.(leaveList(state))
    return true
  }
  if (line.type === nodes.heading) {
    dispatch?.(cursor(toLine(state, node, from), from + 1))
    return true
  }
  if (fieldOf(line)) {
    if (isEmpty(node)) {
      const tr = state.tr.replaceWith(
        from,
        from + node.nodeSize,
        nodes.paragraph.create({ id: newId() }),
      )
      dispatch?.(cursor(tr, from + 1))
    } else if ($from.index(1) > 0) dispatch?.(cursor(state.tr, $from.before() - 1, -1))
    return true
  }
  const above = index > 0 ? state.doc.child(index - 1) : null
  if (!above) return true
  if (above.type === nodes.paragraph) {
    // An empty line above goes, and this block stays what it is.
    if (!isEmpty(above)) return joinBackward(state, dispatch, view)
    dispatch?.(state.tr.delete(from - above.nodeSize, from).scrollIntoView())
    return true
  }
  const end = from - (above.isTextblock ? 1 : 2)
  const { tr } = state
  const takesWords = above.type === nodes.heading || above.type === nodes.list
  if (takesWords || isEmpty(node)) {
    tr.delete(from, from + node.nodeSize)
    if (takesWords && node.content.size) {
      tr.insert(end, above.type === nodes.heading ? plain(node)! : node.content)
    }
    if (tr.doc.childCount === index) tr.insert(tr.doc.content.size, nodes.paragraph.create())
  }
  dispatch?.(cursor(tr, end, -1))
  return true
}

// ------------------------------------------------------------------ moving

/** Where the block ends. In a guide a heading is a step, and everything up to the next one is part of it. */
export function sectionEnd(doc: Node, from: number, steps: boolean) {
  if (!steps || doc.child(from).type !== nodes.heading) return from + 1
  const next = doc.children.findIndex((node, index) => index > from && node.type === nodes.heading)
  return next === -1 ? doc.childCount : next
}

/** Puts a block in front of the one that is at `to` now. Null when nothing moves. */
export function move(
  state: EditorState,
  from: number,
  to: number,
  steps: boolean,
): Transaction | null {
  const { doc } = state
  const end = sectionEnd(doc, from, steps)
  if (to >= from && to <= end) return null
  const part = doc.children.slice(from, end)
  const [start, stop, target] = [startOf(doc, from), startOf(doc, end), startOf(doc, to)]
  const { tr } = state
  tr.delete(start, stop)
  const at = target > start ? target - (stop - start) : target
  tr.insert(at, part)
  const inside = state.selection.from - start
  const isInside = inside > 0 && inside < stop - start
  return cursor(closeHistory(tr), isInside ? at + inside : at + 1)
}

/** One place up or down. A step jumps over the whole step next to it. */
export function moveBy(state: EditorState, from: number, by: -1 | 1, steps: boolean) {
  const { doc } = state
  const end = sectionEnd(doc, from, steps)
  const isStep = steps && doc.child(from).type === nodes.heading
  if (by === 1) {
    if (end >= doc.childCount) return null
    return move(state, from, isStep ? sectionEnd(doc, end, true) : end + 1, steps)
  }
  if (from === 0) return null
  const above = doc.children.slice(0, from).findLastIndex((node) => node.type === nodes.heading)
  return move(state, from, isStep ? Math.max(above, 0) : from - 1, steps)
}

export const moveKey =
  (by: -1 | 1, steps: boolean): Command =>
  (state, dispatch) => {
    const tr = moveBy(state, blockAt(state.selection.$from).index, by, steps)
    if (tr) dispatch?.(tr)
    return true
  }

export function remove(state: EditorState, index: number, steps: boolean) {
  const { doc, tr } = state
  const [from, to] = [startOf(doc, index), startOf(doc, sectionEnd(doc, index, steps))]
  if (from === 0 && to === doc.content.size) tr.replaceWith(from, to, nodes.paragraph.create())
  else tr.delete(from, to)
  return cursor(closeHistory(tr), Math.min(from + 1, tr.doc.content.size), 1)
}

// ------------------------------------------------------------------ words

export const toggle = (name: 'bold' | 'italic' | 'mono') => toggleMark(marks[name]!)

/** The link at the cursor with all its words, or the chosen words. */
export function linkRange(state: EditorState) {
  const { from, to, empty, $from } = state.selection
  if (!$from.parent.type.allowsMarkType(marks.link!)) return null
  const markAt = (node: Node | null | undefined) => node && marks.link!.isInSet(node.marks)
  const found = markAt($from.nodeAfter) || markAt($from.nodeBefore)
  if (!found) return empty ? null : { from, to, href: '' }
  if (!empty) return { from, to, href: String(found.attrs.href) }
  let start = $from.start()
  let end = start
  for (const child of $from.parent.children) {
    if (found.isInSet(child.marks)) end += child.nodeSize
    else if (end >= from && end > start) break
    else start = end = end + child.nodeSize
  }
  return { from: start, to: end, href: String(found.attrs.href) }
}

/** `example.com` is what people type. Null when it is no address that we take. */
export function toAddress(typed: string) {
  const text = typed.trim().replace(/^http:\/\//i, 'https://')
  const isBare = /^[\w-]+(\.[\w-]+)+([/?#]\S*)?$/.test(text)
  const address = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(text)
    ? `mailto:${text}`
    : isBare
      ? `https://${text}`
      : text
  return linkShape.test(address) && address.length <= 500 ? address : null
}

export function setLink(
  state: EditorState,
  range: { from: number; to: number },
  href: string | null,
) {
  const tr = state.tr.removeMark(range.from, range.to, marks.link)
  if (href) tr.addMark(range.from, range.to, marks.link!.create({ href }))
  return tr
}

// ------------------------------------------------------------------ pasted parts

/** Puts blocks at the cursor. One line of text goes into the line that is there. */
export function insert(state: EditorState, parts: (Block | Node)[]): Transaction {
  const all = parts.map((part) =>
    'type' in part && typeof part.type === 'string' ? toNode(part as Block) : (part as Node),
  )
  const tr = closeHistory(state.tr)
  if (!state.selection.empty) tr.deleteSelection()
  const $at = tr.selection.$from
  const line = $at.parent
  const only = all.length === 1 && all[0]!.type === nodes.paragraph ? all[0]! : null
  if (only && line.isTextblock) {
    const content = line.type.allowsMarkType(marks.bold!) ? only.content : null
    if (content) tr.replaceWith($at.pos, $at.pos, content)
    else tr.insertText(only.textContent, $at.pos)
    return tr.scrollIntoView()
  }
  const { node, from } = blockAt($at)
  let at = from + node.nodeSize
  if (node.type === nodes.paragraph && isEmpty(node)) {
    tr.delete(from, at)
    at = from
  } else if (node.type === nodes.paragraph && $at.parentOffset === 0) at = from
  else if (node.type === nodes.paragraph && $at.parentOffset < node.content.size) {
    tr.split($at.pos)
    at = $at.pos + 1
  }
  tr.insert(at, all)
  const size = all.reduce((sum, one) => sum + one.nodeSize, 0)
  return cursor(tr, at + size, -1)
}

const allowsLooks = ($at: ResolvedPos) => $at.parent.type.allowsMarkType(marks.bold!)
export const isInText = ({ selection }: EditorState) =>
  selection instanceof AllSelection || (allowsLooks(selection.$from) && allowsLooks(selection.$to))

/** One line alone is chosen as words, so it can become a link. */
export const chooseAll: Command = (state, dispatch, view) => {
  const { doc, tr } = state
  if (doc.childCount > 1 || !doc.child(0).isTextblock) return selectAll(state, dispatch, view)
  dispatch?.(tr.setSelection(TextSelection.create(doc, 1, doc.content.size - 1)))
  return true
}
