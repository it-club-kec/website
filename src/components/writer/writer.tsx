'use client'

import {
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  useSyncExternalStore,
} from 'react'
import { createPortal, flushSync } from 'react-dom'
import type { Node } from 'prosemirror-model'
import { EditorState, TextSelection } from 'prosemirror-state'
import { closeHistory } from 'prosemirror-history'
import { EditorView } from 'prosemirror-view'
import type { SitePicture } from '@/features/media/picture'
import { PictureDialog } from '@/features/media/picture-dialog'
import type { Block } from '@/lib/blocks'
import type { ShownBlock } from '@/lib/blocks-shown'
import { cx } from '@/lib/cx'
import type { Article, Problem, ProblemKind } from '@/lib/markdown/article'
import { problemWords } from '@/lib/markdown/article'
import { saveFile } from '@/lib/save-file'
import { makeSlug } from '@/lib/slug'
import { fromDraft, summary, toDraft, type Draft } from '@/lib/drafts'
import { Blocks } from '../blocks'
import { Button } from '../button'
import { Dialog } from '../dialog'
import { Help } from '../field'
import { FormContext, useField } from '../form-context'
import { writeValue } from '../hidden-value'
import { Icon } from '../icon'
import { Menu } from '../menu'
import { useToast } from '../toast'
import {
  addBlock,
  addLine,
  blockAt,
  insert,
  isEmpty,
  isInText,
  linkRange,
  move,
  moveBy,
  remove,
  sectionEnd,
  setLink,
  startOf,
  toggle,
  type Kind,
} from './commands'
import { toBlock, toBlocks, toDoc, toJson, toNode } from './convert'
import { MarkdownHelp } from './markdown-help'
import { nodeViews, Pictures } from './node-views'
import { AddList, choicesFor, LinkBox, ModeSwitch, Toolbar, ToolIcon } from './parts'
import { take, withPlaces, type Markdown } from './paste'
import { addMenu, allPlugins, places, withoutKnownIds, type AddMenu } from './plugins'
import { Problems } from './problems'
import { marks, nodes } from './schema'
import { writeText } from './unread'
import { useDrag } from './use-drag'
import look from './writer.module.css'

export type Front = Omit<Article, 'blocks'>

const none: Record<string, string> = {}
/** Send it to the form before you save by yourself. The text answers at once, as before "Save". */
export const readNow = 'writer:read'

const tooLong: Partial<Record<ProblemKind, string>> = {
  tooMany: 'The text has more than 300 parts.',
  tooBig: 'The text is too long.',
}

/** Null for a picture or a program that is only called `.md`. */
function wordsOf(file: ArrayBuffer) {
  try {
    const words = new TextDecoder('utf-8', { fatal: true }).decode(file)
    return words.includes('\0') ? null : words
  } catch {
    return null
  }
}

const never = () => () => {}
const kindNames: Record<string, string> = {
  paragraph: 'Text',
  heading: 'Heading',
  list: 'List',
  quote: 'Quote',
  code: 'Code',
  note: 'Note',
  question: 'Question',
  image: 'Picture',
}

/** What the buttons around the text need to know. It changes far less often than the text. */
type Shot = {
  index: number
  marks: Record<'bold' | 'italic' | 'mono' | 'link', boolean>
  isInText: boolean
  isChosen: boolean
  isFocused: boolean
  add: AddMenu
}

function shotOf(view: EditorView): Shot {
  const { state } = view
  const { selection, storedMarks } = state
  const { from, to, empty, $from } = selection
  const has = (name: string) =>
    empty
      ? Boolean(marks[name]!.isInSet(storedMarks ?? $from.marks()))
      : state.doc.rangeHasMark(from, to, marks[name]!)
  return {
    index: blockAt($from).index,
    marks: {
      bold: has('bold'),
      italic: has('italic'),
      mono: has('mono'),
      link: linkRange(state)?.href ? true : false,
    },
    isInText: isInText(state),
    isChosen: !empty,
    isFocused: view.hasFocus(),
    add: addMenu.getState(state) ?? null,
  }
}
const start: Shot = {
  index: 0,
  marks: { bold: false, italic: false, mono: false, link: false },
  isInText: false,
  isChosen: false,
  isFocused: false,
  add: null,
}

/**
 * The page to type an article on. It stands inside a `Form`, which gets the blocks as one text under
 * `name`: read it on the server with `blocksField` from `lib/blocks`. With `steps` every heading is a
 * numbered step and moves with everything below it. The page keeps `preview` and switches it itself.
 */
export function Writer({
  label,
  name,
  blocks,
  unread,
  pictures,
  steps = false,
  preview = false,
  status,
  above,
  under,
  top,
  front,
  tools,
}: {
  label: string
  name: string
  blocks: Block[]
  /** Markdown that was kept before it became blocks, see `readText`. */
  unread?: string
  /** The pictures of the image blocks, from `picturesById`. */
  pictures: SitePicture[]
  steps?: boolean
  preview?: boolean
  /** Such as "Saved". On a phone it stays in sight while somebody writes. */
  status?: string
  /** What stands above all blocks, and below one, such as the notes of a review. */
  above?: (drafts: Draft[]) => ReactNode
  under?: (draft: Draft, change: (next: Draft) => void) => ReactNode
  /** The title and the summary, on the same sheet as the text. */
  top?: ReactNode
  /** The words at the top of a Markdown file. `onWords` answers with the names it could not use. */
  front?: { words: Front; onWords: (words: Front) => string[] }
  /** One more button beside the switch. */
  tools?: ReactNode
}) {
  const say = useToast()
  const id = useId()
  const { help, aria } = useField({ name })
  const errors = useContext(FormContext)?.errors ?? none

  const host = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const partNames = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView>(null)
  const [first] = useState(() => ({ json: JSON.stringify(blocks), doc: toDoc(blocks) }))
  const [known] = useState(() => new Pictures(pictures))
  const [holders] = useState(() => new Map<number, HTMLElement>())
  const [doc, setDoc] = useState(first.doc)
  const [shot, setShot] = useState(start)
  const [active, setActive] = useState(0)
  const [moved, setMoved] = useState('')
  const [over, setOver] = useState<number | null>(null)
  const [link, setLinkBox] = useState<{ from: number; to: number; href: string } | null>(null)
  const [problems, setProblems] = useState<{ list: Problem[]; hasLines: boolean } | null>(null)
  const [wrong, setWrong] = useState<Map<number, { words: string; node: Node }>>(new Map())
  const [choosing, setChoosing] = useState<{ at: number | null; files: File[] } | null>(null)
  const [markdown, setMarkdown] = useState<Markdown>()
  const [text, setText] = useState<string | null>(unread ?? null)
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  const [found, setFound] = useState<{ name: string; text: string } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const textBox = useRef<HTMLTextAreaElement>(null)

  const now = () => view.current!
  const apply = (tr: EditorState['tr'] | null) => tr && now().dispatch(tr)

  // ---------------------------------------------------------------- what the form sends

  /** The Markdown that is in the text already, and the one that cannot be. */
  const lastRead = useRef<string>(null)
  const refused = useRef<{ text: string; why: string }>(null)

  const valueNow = () => {
    if (!view.current) return null
    const { doc: latest } = view.current.state
    if (text !== null && text !== lastRead.current) {
      const why = refused.current?.text === text ? refused.current.why : ''
      return writeText({ markdown: text, blocks: toBlocks(latest), why })
    }
    // Typed and taken back again is no change.
    return latest.eq(first.doc) ? first.json : toJson(latest)
  }
  /** Tells the form what is in the text now. It waits a moment while somebody types. */
  const tellForm = () => {
    const value = valueNow()
    if (input.current && value !== null) writeValue(input.current, value)
  }
  const send = useEffectEvent(tellForm)
  /** Whoever reads the form gets the words of this moment, also between two letters. */
  const asked = useEffectEvent(({ formData }: FormDataEvent) => {
    const value = valueNow()
    if (value !== null) formData.set(name, value)
  })
  /** Without an event: the page is going, and nobody listens any more. */
  const leaveValue = useEffectEvent(() => {
    const value = valueNow()
    if (input.current && value !== null) input.current.value = value
  })

  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  /** The form looks for the field of an error by its name. The parts of this text have none. */
  const namePart = () => {
    if (!partNames.current || !view.current) return
    const parts = view.current.state.doc.children.flatMap((node) =>
      toBlock(node) ? [nameOf(node)] : [],
    )
    partNames.current.replaceChildren(
      ...parts.map((words, index) => {
        const mark = document.createElement('span')
        mark.dataset.field = `${name}.${index}`
        mark.ariaLabel = words
        return mark
      }),
    )
  }

  const beforeSending = useEffectEvent(() => {
    clearTimeout(timer.current)
    if (text !== null) flushSync(() => readText(text))
    send()
    namePart()
  })
  useEffect(() => {
    const form = input.current?.form
    // On the form itself, so it runs before React hears of it.
    const submitted = () => beforeSending()
    const read = (event: FormDataEvent) => asked(event)
    form?.addEventListener('submit', submitted)
    form?.addEventListener(readNow, submitted)
    form?.addEventListener('formdata', read)
    return () => {
      form?.removeEventListener('submit', submitted)
      form?.removeEventListener(readNow, submitted)
      form?.removeEventListener('formdata', read)
      clearTimeout(timer.current)
    }
  }, [])

  // ---------------------------------------------------------------- the text

  const nameOf = (node: Node) => {
    const block = toBlock(node)
    const words = block ? summary(toDraft(block)) : ''
    const kind = steps && node.type === nodes.heading ? 'Step' : kindNames[node.type.name]!
    return words ? `${kind}: ${words.slice(0, 60)}` : kind
  }

  const looked = useEffectEvent(() => {
    const next = shotOf(now())
    setShot((last) => (JSON.stringify(last) === JSON.stringify(next) ? last : next))
  })

  const askForLink = () => {
    const range = linkRange(now().state)
    if (range) setLinkBox(range)
    else say({ message: 'Choose some words first.' })
  }
  const linkKey = useEffectEvent(askForLink)

  const options = shot.add ? choicesFor(shot.add.query, steps) : []
  const isListOpen = options.length > 0 && shot.isFocused
  const chosen = options[Math.min(active, options.length - 1)]

  const choose = (kind: Kind) => {
    const { state } = now()
    const { $from } = state.selection
    const tr = state.tr.setMeta(addMenu, 'close')
    if (shot.add) tr.delete($from.start(), $from.end())
    apply(addBlock(tr, kind))
    setActive(0)
    now().focus()
  }

  const keyed = useEffectEvent((event: KeyboardEvent) => {
    if (!isListOpen || now().composing || event.isComposing) return false
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (by) setActive((Math.min(active, options.length - 1) + by + options.length) % options.length)
    else if (event.key === 'Enter') choose(chosen!.kind)
    else if (event.key === 'Escape') apply(now().state.tr.setMeta(addMenu, 'close'))
    else return false
    return true
  })

  const taken = useEffectEvent((data: DataTransfer | null) =>
    take(now(), data, {
      onPictures: (files) => setChoosing({ at: null, files }),
      onFile: openFile,
      onProblems: (list) => setProblems(list.length > 0 ? { list, hasLines: false } : null),
      markdown: () => markdown,
    }),
  )

  const typed = useEffectEvent((tr: EditorState['tr']) => {
    if (!tr.docChanged) return
    clearTimeout(timer.current)
    timer.current = setTimeout(() => send(), 400)
    if (under || above) setDoc(now().state.doc)
    setWrong((last) => {
      if (last.size === 0) return last
      const still = new Set(now().state.doc.children)
      const left = new Map([...last].filter(([, { node }]) => still.has(node)))
      return left.size === last.size ? last : left
    })
  })

  /** Next takes the text down when somebody leaves, and puts it up again when they come back. */
  const kept = useRef<EditorState>(null)
  useLayoutEffect(() => {
    const made: EditorView = new EditorView(host.current!, {
      state:
        kept.current ??
        EditorState.create({
          doc: first.doc,
          plugins: allPlugins({
            steps,
            askForLink: () => {
              linkKey()
              return true
            },
          }),
        }),
      nodeViews: nodeViews(known, (at) => setChoosing({ at, files: [] })),
      dispatchTransaction(tr) {
        const next = made.state.applyTransaction(tr)
        made.updateState(next.state)
        next.transactions.forEach((one) => typed(one))
        looked()
      },
      // Room for the bar of a phone, so it never covers the line with the cursor.
      scrollThreshold: { top: 60, right: 0, bottom: 90, left: 0 },
      scrollMargin: { top: 70, right: 0, bottom: 100, left: 0 },
      handleKeyDown: (_, event) => keyed(event),
      handlePaste: (_, event) => taken(event.clipboardData),
      handleDrop: (_, event, __, isOwn) => {
        if (isOwn) return false
        const at = made.posAtCoords({ left: event.clientX, top: event.clientY })
        if (at) {
          const { doc: latest, tr } = made.state
          made.dispatch(tr.setSelection(TextSelection.near(latest.resolve(at.pos))))
        }
        return taken(event.dataTransfer)
      },
      transformPasted: (slice) => withoutKnownIds(slice, made.state.doc),
      handleDOMEvents: {
        focus: () => void setTimeout(() => !made.isDestroyed && looked()),
        blur: () => void setTimeout(() => !made.isDestroyed && looked()),
      },
    })
    view.current = made
    return () => {
      leaveValue()
      kept.current = made.state
      made.destroy()
      view.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the text belongs to the person now
  }, [])

  const isInvalid = wrong.size > 0 || Boolean(help.error)
  useLayoutEffect(() => {
    now().setProps({
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': label,
        'aria-describedby': cx(`${id}-hint`, aria['aria-describedby']),
        class: cx(look.text, steps && look.steps),
        'data-field': name,
        ...(isInvalid && { 'aria-invalid': 'true' }),
        ...(isListOpen && {
          'aria-controls': `${id}-add`,
          'aria-activedescendant': `${id}-add-${chosen!.kind}`,
        }),
      },
    })
  })

  // Loaded after the page is there, so "Copy" and "paste" do not have to wait for it.
  useEffect(() => {
    import('@/lib/markdown').then(setMarkdown, () => {})
  }, [])

  const seenPictures = useRef(pictures)
  useEffect(() => {
    if (seenPictures.current === pictures) return
    seenPictures.current = pictures
    known.add(pictures)
  }, [pictures, known])

  // ---------------------------------------------------------------- errors of the server

  const [seenErrors, setSeenErrors] = useState(errors)
  const showErrors = useEffectEvent(() => {
    const filled = now().state.doc.children.filter((node) => toBlock(node))
    const next = new Map<number, { words: string; node: Node }>()
    for (const [path, words] of Object.entries(errors)) {
      const part = path.startsWith(`${name}.`)
        ? filled[Number(path.slice(name.length + 1).split('.')[0])]
        : null
      if (part) next.set(part.attrs.id as number, { words, node: part })
    }
    setWrong(next)
    const [one] = next.values()
    if (!one) return
    const { doc: latest, tr } = now().state
    const at = startOf(latest, latest.children.indexOf(one.node))
    now().dispatch(tr.setSelection(TextSelection.near(latest.resolve(at + 1))).scrollIntoView())
  })
  if (errors !== seenErrors) setSeenErrors(errors)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only the text knows which part is meant
    if (Object.keys(seenErrors).length > 0) showErrors()
  }, [seenErrors])

  // ---------------------------------------------------------------- places below a block

  const change = (blockId: number, next: Draft) => {
    const { state } = now()
    const index = state.doc.children.findIndex((node) => node.attrs.id === blockId)
    const block = fromDraft(next)
    if (index < 0 || !block) return
    const [from, node] = [startOf(state.doc, index), state.doc.child(index)]
    apply(
      closeHistory(state.tr).replaceWith(
        from,
        from + node.nodeSize,
        toNode({ ...block, id: blockId }),
      ),
    )
  }
  const draftOf = (node: Node): Draft => {
    const block = toBlock(node)
    return block
      ? toDraft(block)
      : { id: (node.attrs.id as number | null) ?? undefined, type: 'text', text: '' }
  }
  // They stand inside the text, and only a browser has one.
  const isInBrowser = useSyncExternalStore(
    never,
    () => true,
    () => false,
  )
  const slots = (isInBrowser ? doc.children : []).flatMap((node) => {
    const blockId = node.attrs.id as number | null
    if (!blockId) return []
    const notes = under?.(draftOf(node), (next) => change(blockId, next))
    const error = wrong.get(blockId)?.words
    const hasNotes = Array.isArray(notes) ? notes.length > 0 : Boolean(notes)
    return hasNotes || error ? [{ blockId, notes, error }] : []
  })
  const slotIds = slots.map(({ blockId }) => blockId).join()
  const holderOf = (blockId: number) => {
    let holder = holders.get(blockId)
    if (!holder) {
      holder = document.createElement('div')
      holder.className = 'grid grid-cols-1 gap-3 mt-3 whitespace-normal type-body-md'
      holder.contentEditable = 'false'
      holders.set(blockId, holder)
    }
    return holder
  }
  useLayoutEffect(() => {
    const shown = new Map(
      slotIds ? slotIds.split(',').map((one) => [Number(one), holders.get(Number(one))!]) : [],
    )
    now().dispatch(now().state.tr.setMeta(places, shown))
  }, [slotIds, holders])

  // ---------------------------------------------------------------- moving

  const rows = () => {
    const { state } = now()
    return state.doc.children.map((_, index) => now().nodeDOM(startOf(state.doc, index)) as Element)
  }
  const tell = (tr: EditorState['tr'] | null) => {
    if (!tr) return
    apply(tr)
    const { state } = now()
    setOver(null)
    setMoved(`Now ${blockAt(state.selection.$from).index + 1} of ${state.doc.childCount}.`)
  }
  /** An open menu lies over other parts, and has to stay with its own. */
  const hasOpenMenu = () => Boolean(sheet.current?.querySelector(':popover-open'))
  const drag = useDrag(rows, (from, to) => tell(move(now().state, from, to, steps)))
  const current = drag.from ?? over ?? shot.index

  /** Where the buttons beside a block, the list and the bar stand. */
  const [spot, setSpot] = useState({
    block: 0,
    line: null as number | null,
    left: 0,
    up: 0,
    down: 0,
    goesUp: false,
    room: 340,
    height: 0,
  })
  useLayoutEffect(() => {
    const place = () => {
      if (!view.current || !sheet.current || text !== null || preview) return
      const frame = sheet.current.getBoundingClientRect()
      const { state } = view.current
      const all = rows()
      const block = all[Math.min(current, all.length - 1)]?.getBoundingClientRect()
      const at = view.current.coordsAtPos(state.selection.from)
      const mark =
        drag.to === undefined
          ? null
          : all[Math.min(drag.to, all.length - 1)]!.getBoundingClientRect()
      // The keyboard of a phone covers a part of the window, and the bar stands above it.
      const visual = window.visualViewport
      const end =
        (visual ? visual.offsetTop + visual.height : innerHeight) - (innerWidth < 768 ? 72 : 8)
      const [below, over] = [end - at.bottom - 8, at.top - (visual?.offsetTop ?? 0) - 16]
      // Upwards it stands on the words just written, so it stays small there and scrolls.
      const goesUp = below < 240 && over > below
      const next = {
        goesUp,
        room: Math.max(120, goesUp ? Math.min(240, over) : below),
        height: frame.height,
        block: (block?.top ?? frame.top) - frame.top,
        line: mark && (drag.to === all.length ? mark.bottom : mark.top) - frame.top,
        left: Math.max(0, Math.min(at.left - frame.left, frame.width - 320)),
        up: at.top - frame.top,
        down: at.bottom - frame.top,
      }
      setSpot((last) => (JSON.stringify(last) === JSON.stringify(next) ? last : next))
    }
    place()
    const watch = new ResizeObserver(place)
    watch.observe(host.current!)
    return () => watch.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `rows` only reads the page
  }, [current, drag.to, shot, link, text, preview])

  const actOn = (work: (state: EditorState, index: number) => EditorState['tr'] | null) => {
    apply(work(now().state, current))
    setOver(null)
    now().focus()
  }
  const plus = (index: number) => {
    const { state } = now()
    const node = state.doc.child(index)
    const at = startOf(state.doc, index)
    const isFree = node.type === nodes.paragraph && isEmpty(node)
    apply(
      isFree
        ? state.tr.setSelection(TextSelection.create(state.doc, at + 1))
        : addLine(state, index),
    )
    setOver(null)
    now().focus()
    apply(now().state.tr.setMeta(addMenu, 'open'))
  }
  const blockMenu = (index: number) => {
    const latest = view.current?.state.doc ?? doc
    const node = latest.maybeChild(index)
    if (!node) return null
    return (
      <Menu
        label={`More for ${nameOf(node)}`}
        items={[
          ...(index > 0
            ? [
                {
                  label: 'Move up',
                  icon: 'arrow-upward' as const,
                  onSelect: () => tell(moveBy(now().state, index, -1, steps)),
                },
              ]
            : []),
          ...(sectionEnd(latest, index, steps) < latest.childCount
            ? [
                {
                  label: 'Move down',
                  icon: 'arrow-downward' as const,
                  onSelect: () => tell(moveBy(now().state, index, 1, steps)),
                },
              ]
            : []),
          {
            label: 'Write above',
            icon: 'add',
            onSelect: () => actOn((state) => addLine(state, index, true)),
          },
          {
            label: 'Remove',
            icon: 'delete',
            danger: true,
            onSelect: () => {
              actOn((state) => remove(state, index, steps))
              say({ message: 'Removed. Press Ctrl or ⌘ and Z to bring it back.' })
            },
          },
        ]}
      />
    )
  }

  // ---------------------------------------------------------------- Markdown

  const fileName = `${makeSlug(front?.words.title ?? '') || 'article'}.md`
  const asText = () => markdown!.toMarkdown({ ...front?.words, blocks: toBlocks(now().state.doc) })

  function replaceAll(next: Block[], list: Problem[]) {
    const { state } = now()
    const parts = withPlaces(markdown!.keepIds(toBlocks(state.doc), next), list)
    const tr = closeHistory(state.tr)
    apply(
      tr.replaceWith(
        0,
        state.doc.content.size,
        parts.length > 0 ? parts : [nodes.paragraph.create()],
      ),
    )
  }

  /** Takes over what stands in the Markdown box. False when words would be missing. */
  function readText(typed: string): boolean {
    if (typed === lastRead.current) {
      input.current?.setCustomValidity('')
      // Only what was refused since is over. After a quick Save this runs once more for the same words.
      if (refused.current) setProblems(null)
      refused.current = null
      return true
    }
    if (!markdown) {
      input.current?.setCustomValidity('This part is still loading. Try again in a moment.')
      return false
    }
    const {
      blocks: next,
      problems: list,
      ...words
    } = markdown.fromMarkdown(typed, { hasTitle: Boolean(front) })
    const serious = list.find(markdown.isSerious)
    // A file that was refused leaves the text as it is, and that one can still be saved.
    input.current?.setCustomValidity(serious && text !== null ? problemWords[serious.kind] : '')
    if (serious) {
      refused.current = { text: typed, why: tooLong[serious.kind] ?? '' }
      // Now the form knows why.
      setTimeout(tellForm)
      setProblems({ list: [serious], hasLines: true })
      return false
    }
    refused.current = null
    const unused = front?.onWords(words) ?? []
    const all = [...unused.map((detail): Problem => ({ kind: 'about', line: 1, detail })), ...list]
    setProblems(all.length > 0 ? { list: all, hasLines: true } : null)
    if (
      JSON.stringify(next) !==
      JSON.stringify(toBlocks(now().state.doc).map((block) => ({ ...block, id: undefined })))
    ) {
      replaceAll(next, list)
    }
    if (text !== null) lastRead.current = typed
    setTimeout(tellForm)
    return true
  }

  const readSoon = useEffectEvent(() => void (text !== null && readText(text)))
  useEffect(() => {
    if (text === null) return
    const wait = setTimeout(() => readSoon(), 600)
    return () => clearTimeout(wait)
  }, [text, markdown])

  function switchTo(isMarkdown: boolean) {
    if (!markdown) return say({ message: 'This part is still loading. Try again in a moment.' })
    if (isMarkdown) {
      setProblems(null)
      const words = asText()
      lastRead.current = words
      setText(words)
      return
    }
    if (text !== null && !readText(text)) return
    lastRead.current = null
    setText(null)
  }

  async function openFile(file: File) {
    if (file.size > 2_000_000)
      return say({ message: 'This file is too large. Use at most 600,000 letters.' })
    const words = wordsOf(await file.arrayBuffer())
    if (words === null) {
      return say({ message: 'This file holds no text that we can read. Save it as UTF-8 text.' })
    }
    const opened = { name: file.name, text: words }
    if (toBlocks(now().state.doc).length > 0) setFound(opened)
    else takeFile(opened.text)
  }
  function takeFile(content: string) {
    setFound(null)
    if (!markdown) return say({ message: 'This part is still loading. Try again in a moment.' })
    if (text !== null) setText(content)
    if (readText(content)) say({ message: 'The file is in your text now.' })
  }
  async function copy() {
    if (!markdown) return say({ message: 'This part is still loading. Try again in a moment.' })
    try {
      await navigator.clipboard.writeText(text ?? asText())
      say({ message: 'Copied as Markdown' })
    } catch {
      say({ message: 'Could not copy. Use Download instead.' })
    }
  }
  const download = () =>
    markdown
      ? saveFile(fileName, text ?? asText(), 'text/markdown')
      : say({ message: 'This part is still loading. Try again in a moment.' })

  // ---------------------------------------------------------------- pictures

  function pick(picture: SitePicture) {
    known.add([picture])
    const { state } = now()
    if (choosing?.at !== null && choosing?.at !== undefined) {
      apply(state.tr.setNodeAttribute(choosing.at, 'media', picture.id))
    } else apply(insert(state, [{ type: 'image', mediaId: picture.id, caption: '' }]))
    const files = choosing?.files.slice(1) ?? []
    setTimeout(() => setChoosing(files.length > 0 ? { at: null, files } : null))
  }

  // ---------------------------------------------------------------- the page

  const value = (
    <>
      <input ref={input} type="text" hidden name={name} defaultValue={first.json} />
      <div ref={partNames} hidden />
    </>
  )
  const shown = preview
    ? toBlocks(view.current?.state.doc ?? first.doc).flatMap((block): ShownBlock[] => {
        if (block.type !== 'image') return [block]
        const picture = known.get(block.mediaId)
        return picture ? [{ ...block, picture }] : []
      })
    : []
  const tooling = {
    marks: shot.marks,
    isInText: shot.isInText,
    onMark: (mark: 'bold' | 'italic' | 'mono') => {
      toggle(mark)(now().state, (tr) => apply(tr))
      now().focus()
    },
    onLink: askForLink,
  }
  const currentNode = (view.current?.state.doc ?? doc).maybeChild(current)
  const linkBox = link && (
    <LinkBox
      href={link.href}
      onSave={(address) => {
        apply(setLink(now().state, link, address))
        setLinkBox(null)
        now().focus()
      }}
      onRemove={() => {
        apply(setLink(now().state, link, null))
        setLinkBox(null)
        now().focus()
      }}
      onClose={() => {
        setLinkBox(null)
        now().focus()
      }}
    />
  )

  return (
    <>
      {/* Before the text, so the form finds a part before it finds the whole text. */}
      {value}
      {preview && (
        <>
          <Blocks blocks={shown} steps={steps} />
          {shown.length === 0 && <p className="text-muted">There is nothing to show yet.</p>}
        </>
      )}
      <div hidden={preview} className="grid min-w-0 grid-cols-1 gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <ModeSwitch isMarkdown={text !== null} onChange={switchTo} />
          <div className="ms-auto flex flex-wrap items-center gap-1">
            <div className="hidden flex-wrap tablet:flex">
              <Button variant="ghost" size="md" onClick={() => fileInput.current?.click()}>
                Open a file
              </Button>
              <Button variant="ghost" size="md" onClick={copy}>
                Copy as Markdown
              </Button>
              <Button variant="ghost" size="md" onClick={download}>
                Download
              </Button>
            </div>
            <div className="tablet:hidden">
              <Menu
                label="More for this text"
                items={[
                  {
                    label: 'Open a file',
                    icon: 'upload',
                    onSelect: () => fileInput.current?.click(),
                  },
                  { label: 'Copy as Markdown', icon: 'content-copy', onSelect: copy },
                  { label: 'Download', icon: 'download', onSelect: download },
                ]}
              />
            </div>
            {tools}
          </div>
          <input
            ref={fileInput}
            type="file"
            form="none"
            accept=".md,.markdown,text/markdown"
            hidden
            aria-label="Open a Markdown file"
            onChange={({ target }) => {
              const file = target.files?.[0]
              if (file) void openFile(file)
              target.value = ''
            }}
          />
        </div>
        {problems && (
          <Problems
            problems={problems.list}
            hasLines={problems.hasLines}
            onClose={() => setProblems(null)}
          />
        )}
        <p role="status" className="sr-only">
          {moved}
        </p>
        <div
          ref={sheet}
          hidden={text !== null}
          onPointerMove={(event) => {
            if (event.pointerType !== 'mouse' || drag.from !== undefined || !view.current) return
            if (hasOpenMenu()) return
            const row = rows().findIndex(
              (one) => event.clientY <= one.getBoundingClientRect().bottom,
            )
            if (
              host.current &&
              event.clientY >= host.current.getBoundingClientRect().top &&
              row >= 0
            )
              setOver(row)
          }}
          onPointerLeave={() => !hasOpenMenu() && setOver(null)}
          className={cx(
            'relative grid min-w-0 grid-cols-1 gap-4',
            top
              ? 'border border-default bg-surface px-4 py-5 tablet:px-12 tablet:py-10'
              : 'tablet:px-12',
          )}
        >
          {top}
          {above && (
            <div className="grid grid-cols-1 gap-4 empty:hidden">
              {above(doc.children.map(draftOf))}
            </div>
          )}
          <p id={`${id}-hint`} className="sr-only">
            Press / in an empty line to add something. Alt, Shift and an arrow key move a part.
          </p>
          <div ref={host} />
          <div
            style={{ top: spot.block }}
            className="absolute start-0 hidden w-12 justify-center tablet:flex"
          >
            {currentNode && (
              <>
                <button
                  type="button"
                  aria-label={`Add below ${nameOf(currentNode)}`}
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => plus(current)}
                  className="grid h-8 w-6 place-items-center text-muted hover:bg-quiet-hover hover:text-default"
                >
                  <Icon name="add" />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${nameOf(currentNode)}`}
                  aria-describedby={`${id}-move`}
                  className="grid h-8 w-6 cursor-grab touch-none place-items-center text-muted hover:bg-quiet-hover hover:text-default active:cursor-grabbing"
                  {...drag.handle(current)}
                  onKeyDown={(event) => {
                    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
                    event.preventDefault()
                    tell(moveBy(now().state, current, event.key === 'ArrowUp' ? -1 : 1, steps))
                  }}
                >
                  <Icon name="menu" />
                </button>
              </>
            )}
          </div>
          <p id={`${id}-move`} hidden>
            Drag it, or use the arrow keys.
          </p>
          <div style={{ top: spot.block }} className="absolute end-1 hidden tablet:block">
            {blockMenu(current)}
          </div>
          {spot.line !== null && (
            <span
              aria-hidden
              style={{ top: spot.line - 9 }}
              className="absolute inset-x-4 h-1 bg-strong tablet:inset-x-12"
            />
          )}
          {isListOpen && (
            <div
              style={{
                insetInlineStart: spot.left,
                maxHeight: spot.room,
                ...(spot.goesUp ? { bottom: spot.height - spot.up + 8 } : { top: spot.down + 8 }),
              }}
              className="absolute z-20 flex max-w-full"
            >
              <AddList
                id={`${id}-add`}
                options={options}
                active={options.indexOf(chosen!)}
                onActive={setActive}
                onChoose={choose}
              />
            </div>
          )}
          {link ? (
            <div
              style={{ top: spot.down + 8, insetInlineStart: spot.left }}
              className="absolute z-10 max-w-full"
            >
              {linkBox}
            </div>
          ) : (
            shot.isChosen &&
            shot.isInText && (
              <div
                style={{ top: spot.up - 52, insetInlineStart: spot.left }}
                className="absolute z-10 hidden max-w-full tablet:block"
              >
                <Toolbar tools={tooling} label="Look of the words" onLeave={() => now().focus()} />
              </div>
            )
          )}
          {text === null && !preview && (
            <PhoneBar status={status} isWide={Boolean(top)}>
              <Toolbar
                tools={tooling}
                label="Add something and change words"
                onLeave={() => now().focus()}
                before={
                  <ToolIcon label="Add something" icon="add" onClick={() => plus(shot.index)} />
                }
                after={blockMenu(shot.index)}
              />
            </PhoneBar>
          )}
        </div>
        {text !== null && (
          <div className="grid grid-cols-1 gap-2">
            <label htmlFor={`${id}-text`} className="sr-only">
              {label} as Markdown
            </label>
            <textarea
              ref={textBox}
              id={`${id}-text`}
              form="none"
              value={text}
              rows={Math.max(16, text.split('\n').length + 1)}
              spellCheck={false}
              autoCapitalize="off"
              onChange={(event) => setText(event.target.value)}
              className="field-sizing-content max-h-[80dvh] min-h-96 w-full resize-y border border-default bg-surface px-4 py-5 type-code tablet:px-12 tablet:py-10"
            />
            <div>
              <Button variant="ghost" size="md" onClick={() => setIsHelpOpen(true)}>
                How to write Markdown here
              </Button>
            </div>
            {!preview && <PhoneBar status={status} />}
          </div>
        )}
        <div className="empty:hidden">
          <Help {...help} />
        </div>
      </div>
      {slots.map(({ blockId, notes, error }) =>
        createPortal(
          <>
            {notes}
            {error && <Help id={`${id}-${blockId}`} error={error} />}
          </>,
          holderOf(blockId),
          String(blockId),
        ),
      )}
      <PictureDialog
        key={choosing?.files[0]?.name ?? 'choose'}
        open={choosing !== null}
        file={choosing?.files[0]}
        onClose={() => setChoosing(null)}
        onPick={pick}
      />
      <MarkdownHelp
        open={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        hasFront={Boolean(front)}
      />
      <Dialog
        open={found !== null}
        onClose={() => setFound(null)}
        title="Replace your text?"
        actions={
          <>
            <Button variant="secondary" onClick={() => setFound(null)}>
              Keep mine
            </Button>
            <Button onClick={() => found && takeFile(found.text)}>Replace it</Button>
          </>
        }
      >
        The words of {found?.name} take the place of what is here. You can undo it.
      </Dialog>
    </>
  )
}

/** Stays at the bottom, above the keyboard. Only the visual viewport knows where that is. */
function PhoneBar({
  status,
  isWide = false,
  children,
}: {
  status?: string
  /** Over the empty edges of the sheet, or its buttons need two lines on a small phone. */
  isWide?: boolean
  children?: ReactNode
}) {
  const [room, setRoom] = useState(0)
  useEffect(() => {
    const visual = window.visualViewport
    if (!visual) return
    const look = () =>
      setRoom(Math.max(0, Math.round(innerHeight - visual.height - visual.offsetTop)))
    look()
    visual.addEventListener('resize', look)
    visual.addEventListener('scroll', look)
    return () => {
      visual.removeEventListener('resize', look)
      visual.removeEventListener('scroll', look)
    }
  }, [])
  return (
    <div
      style={{ bottom: room + 12 }}
      className={cx('sticky z-10 tablet:hidden', isWide && '-mx-4')}
    >
      {status && (
        <p
          aria-hidden
          className="line-clamp-2 w-fit max-w-full border border-b-0 border-default bg-surface px-2 py-0.5 type-body-sm text-muted"
        >
          {status}
        </p>
      )}
      {children}
    </div>
  )
}
