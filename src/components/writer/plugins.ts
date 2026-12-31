import type { Node, Slice } from 'prosemirror-model'
import { Fragment, Slice as SliceOf } from 'prosemirror-model'
import { Plugin, PluginKey, type Command, type EditorState } from 'prosemirror-state'
import { baseKeymap, chainCommands } from 'prosemirror-commands'
import { history, redo, undo } from 'prosemirror-history'
import { InputRule, inputRules, undoInputRule } from 'prosemirror-inputrules'
import { keymap } from 'prosemirror-keymap'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { linkShape } from '@/lib/link-shape'
import {
  addBlock,
  backspace,
  chooseAll,
  cursor,
  enter,
  isEmpty,
  moveKey,
  newLine,
  toggle,
  type Kind,
} from './commands'
import { newId } from './convert'
import { fieldOf, marks, nodes } from './schema'
import look from './writer.module.css'

// ------------------------------------------------------------------ one number for every block

/**
 * Every block has a number, and no number is there twice. After a split the words keep it, and the
 * empty line gets a new one. There is always a line to type on at the end.
 */
export const numbers = new Plugin({
  appendTransaction(transactions, _, state) {
    const { doc, tr } = state
    if (!transactions.some(({ docChanged }) => docChanged)) return null
    const owner = new Map<number, Node>()
    for (const node of doc.children) {
      const id = node.attrs.id as number | null
      const other = id && owner.get(id)
      if (id && (!other || (isEmpty(other) && !isEmpty(node)))) owner.set(id, node)
    }
    let isChanged = false
    doc.forEach((node, at) => {
      const id = node.attrs.id as number | null
      if (id && owner.get(id) === node) {
        // The same node can stand there twice.
        owner.delete(id)
        return
      }
      tr.setNodeAttribute(at, 'id', newId())
      isChanged = true
    })
    if (doc.lastChild?.type !== nodes.paragraph) {
      tr.insert(doc.content.size, nodes.paragraph.create({ id: newId() }))
      isChanged = true
    }
    // Backspace right after a sign still gives the sign back.
    return isChanged ? tr.setMeta(signs, signs.getState(state)) : null
  },
})

/** A copy gets a new number, and a part that was cut out keeps its own. */
export function withoutKnownIds(slice: Slice, doc: Node) {
  const known = new Set(doc.children.map(({ attrs }) => attrs.id as number))
  const clean = slice.content.content.map((node) =>
    known.has(node.attrs.id as number)
      ? node.type.create({ ...node.attrs, id: null }, node.content, node.marks)
      : node,
  )
  return new SliceOf(Fragment.from(clean), slice.openStart, slice.openEnd)
}

// ------------------------------------------------------------------ signs while typing

const isLine = ({ selection: { $from } }: EditorState) => $from.parent.type === nodes.paragraph

const turnInto = (sign: RegExp, kind: Kind) =>
  new InputRule(sign, (state, _, start, end) =>
    isLine(state) ? addBlock(state.tr.delete(start, end), kind) : null,
  )

function wrapIn(sign: RegExp, name: 'bold' | 'italic' | 'mono', length: number) {
  return new InputRule(sign, (state, match, start, end) => {
    const type = marks[name]!
    const [all, part] = [match[0], match[1]!]
    if (!state.selection.$from.parent.type.allowsMarkType(type)) return null
    const from = start + all.length - part.length
    const { tr } = state
    // The last sign is typed right now, so it is not in the text yet.
    tr.delete(end - (length - 1), end)
    tr.addMark(from + length, end - (length - 1), type.create())
    tr.delete(from, from + length)
    return tr.removeStoredMark(type)
  })
}

const signs = inputRules({
  rules: [
    turnInto(/^#{2,6}\s$/, 'heading'),
    turnInto(/^[-*+]\s$/, 'list'),
    turnInto(/^1[.)]\s$/, 'numbers'),
    turnInto(/^>\s$/, 'quote'),
    turnInto(/^```$/, 'code'),
    wrapIn(/(?:^|[^*\\])(\*\*[^*\s](?:[^*]*[^*\s])?\*\*)$/, 'bold', 2),
    wrapIn(/(?:^|[^*\\])(\*[^*\s](?:[^*]*[^*\s])?\*)$/, 'italic', 1),
    wrapIn(/(?:^|[^`\\])(`[^`]+`)$/, 'mono', 1),
    // An address becomes a link with the space after it.
    new InputRule(
      /(?:^|\s)(https:\/\/[^\s<>\\]*[^\s<>\\.,:;!?'"()*_~])([.,:;!?)]*)\s$/,
      (state, match, start, end) => {
        const href = match[1]!
        const { $from } = state.selection
        if (!$from.parent.type.allowsMarkType(marks.link!) || !linkShape.test(href)) return null
        const from = end - href.length - match[2]!.length
        if (href.length > 500 || state.doc.rangeHasMark(start, end, marks.link!)) return null
        return state.tr

          .addMark(from, from + href.length, marks.link!.create({ href }))
          .insertText(match[0].at(-1)!, end)
          .removeStoredMark(marks.link!)
      },
    ),
    new InputRule(/\[([^[\]]+)\]\(([^()\s]+)\)$/, (state, match, start, end) => {
      const [, words, href] = match
      if (!state.selection.$from.parent.type.allowsMarkType(marks.link!) || !linkShape.test(href!))
        return null
      const tr = state.tr.insertText(words!, start, end)
      return tr
        .addMark(start, start + words!.length, marks.link!.create({ href }))
        .removeStoredMark(marks.link!)
    }),
  ],
})

/** The cursor goes back behind the sign, also when the block around it was replaced. */
const undoSign: Command = (state, dispatch) => {
  const last = signs.getState(state) as { from: number; text: string } | null
  return undoInputRule(
    state,
    dispatch && ((tr) => dispatch(cursor(tr, last!.from + last!.text.length))),
  )
}

// ------------------------------------------------------------------ the list after "/"

export type AddMenu = { from: number; query: string; isTyped: boolean } | null
export const addMenu = new PluginKey<AddMenu>('add')

const menu = new Plugin<AddMenu>({
  key: addMenu,
  state: {
    init: () => null,
    apply(tr, now, _, state) {
      const asked = tr.getMeta(addMenu) as 'open' | 'close' | undefined
      if (asked === 'close') return null
      const { $from, empty } = state.selection
      const text = $from.parent.textContent
      if (!empty || $from.parent.type !== nodes.paragraph || $from.parentOffset !== text.length)
        return null
      const from = $from.start()
      if (asked === 'open') return { from, query: '', isTyped: false }
      const isTyped = now ? now.isTyped : true
      const isOpen = now ? now.from === from : tr.docChanged && text === '/'
      const query = isTyped ? text.slice(1) : text
      const fits = isTyped ? text.startsWith('/') : true
      return isOpen && fits && !/\s\s|^\s/.test(query) ? { from, query, isTyped } : null
    },
  },
})

// ------------------------------------------------------------------ what stands in an empty line

const hints = (steps: boolean) =>
  new Plugin({
    props: {
      decorations({ doc, selection }) {
        const shown: Decoration[] = []
        const isBare = doc.childCount === 1 && isEmpty(doc)
        doc.descendants((node, at) => {
          if (!node.isTextblock) return true
          if (node.content.size > 0) return false
          const isHere =
            selection.empty && selection.$from.parent === node && selection.from === at + 1
          const known = fieldOf(node)
          let hint = known?.hint
          if (node.type === nodes.paragraph && (isBare || isHere)) {
            hint = 'Write, or press / to add something'
          }
          if (node.type === nodes.heading) hint = steps ? 'Name of the step' : 'Heading'
          if (hint)
            shown.push(
              Decoration.node(at, at + node.nodeSize, {
                class: look.empty,
                'data-hint': hint,
                // A phone keyboard hides its "/", and the bar there has a plus.
                'data-hint-phone': hint.replace('press /', 'tap +'),
              }),
            )
          return false
        })
        return DecorationSet.create(doc, shown)
      },
    },
  })

// ------------------------------------------------------------------ places below a block

export const places = new PluginKey<ReadonlyMap<number, HTMLElement>>('places')

/** Holds an element below a block, where the page shows a note or an error. */
const below = new Plugin<ReadonlyMap<number, HTMLElement>>({
  key: places,
  state: {
    init: () => new Map(),
    apply: (tr, now) => (tr.getMeta(places) as ReadonlyMap<number, HTMLElement> | undefined) ?? now,
  },
  props: {
    decorations(state) {
      const now = places.getState(state)
      if (!now?.size) return null
      const shown: Decoration[] = []
      state.doc.forEach((node, at) => {
        const element = now.get(node.attrs.id as number)
        if (!element) return
        shown.push(
          Decoration.widget(at + node.nodeSize, element, {
            key: `below-${node.attrs.id}`,
            side: -1,
            ignoreSelection: true,
            stopEvent: () => true,
          }),
        )
      })
      return DecorationSet.create(state.doc, shown)
    },
  },
})

export function allPlugins({ steps, askForLink }: { steps: boolean; askForLink: Command }) {
  return [
    menu,
    signs,
    keymap({
      'Mod-a': chooseAll,
      'Mod-b': toggle('bold'),
      'Mod-i': toggle('italic'),
      'Mod-e': toggle('mono'),
      'Mod-k': askForLink,
      'Mod-z': undo,
      'Mod-y': redo,
      'Mod-Shift-z': redo,
      'Alt-Shift-ArrowUp': moveKey(-1, steps),
      'Alt-Shift-ArrowDown': moveKey(1, steps),
      Enter: enter,
      'Shift-Enter': newLine,
      'Mod-Enter': newLine,
      Backspace: chainCommands(undoSign, backspace),
    }),
    keymap(baseKeymap),
    history(),
    numbers,
    hints(steps),
    below,
  ]
}
