import type { ListItem, List, Nodes, Paragraph, PhrasingContent, RootContent, Strong } from 'mdast'
import type { Block, RichText } from '@/lib/blocks'
import { linkShape } from '@/lib/link-shape'
import type { Problem, ProblemKind } from './article'
import { isQuestion, toneOf, tones } from './notes'
import { oneLine, plainText, softLines, tidyLines, type Span } from './spans'
import { tidyBlock } from './tidy'

const deepest = 30
const mostBlocks = 300
type Look = Omit<Span, 'text'>
type Picture = { url: string; alt: string }
type Piece = Span | { picture: Picture }

/** Never cuts an emoji in half. */
function pieces(text: string, most: number, sign?: string): string[] {
  const done: string[] = []
  for (let rest = text; rest;) {
    let end = Math.min(most, rest.length)
    if (end < rest.length) {
      const nice = sign ? rest.lastIndexOf(sign, end - 1) + 1 : 0
      if (nice > 0) end = nice
      else if (/[\uD800-\uDBFF]/.test(rest[end - 1]!)) end--
    }
    done.push(rest.slice(0, end))
    rest = rest.slice(end)
  }
  return done
}

/**
 * Makes our blocks of a tree of Markdown. The same for a file and for pasted HTML, so both keep and
 * lose the same things. `file` is there for a text: only in its source a written `\,` differs from `,`.
 */
export function toBlocks(
  children: RootContent[],
  file?: { source: string; linesBefore: number; phrase: (words: string) => string },
) {
  const blocks: Block[] = []
  const problems: Problem[] = []
  const addresses = new Map<string, string>()
  const lineOf = (node: Nodes) => (node.position?.start.line ?? 1) + (file?.linesBefore ?? 0)
  const say = (kind: ProblemKind, node: Nodes, more?: Partial<Problem>) =>
    problems.push({ kind, line: lineOf(node), ...more })

  const collect = (nodes: Nodes[], depth: number) => {
    for (const node of nodes) {
      if (node.type === 'definition' && !addresses.has(node.identifier)) {
        addresses.set(node.identifier, node.url)
      } else if ('children' in node && depth < deepest) collect(node.children, depth + 1)
    }
  }
  collect(children, 0)

  // ---------------------------------------------------------------- words

  function inline(nodes: Nodes[], look: Look = {}, depth = 0): Piece[] {
    return nodes.flatMap((node): Piece[] => {
      const go = (more: Look = {}) =>
        depth > deepest || !('children' in node)
          ? []
          : inline(node.children, { ...look, ...more }, depth + 1)
      switch (node.type) {
        case 'text':
          return withLinks(softLines(node.value), node).map((span) => ({
            ...span,
            ...look,
          }))
        case 'break':
          return [{ text: '\n', ...look }]
        case 'inlineCode':
          return node.value ? [{ text: node.value, ...look, code: true }] : []
        case 'strong':
          return go({ bold: true })
        case 'emphasis':
          return go({ italic: true })
        case 'delete':
          say('crossed', node)
          return go()
        case 'link':
          return go(linkTo(node.url, node))
        case 'linkReference':
          return go(linkTo(addresses.get(node.identifier) ?? '', node))
        case 'image':
          return [{ picture: { url: node.url, alt: node.alt ?? '' } }]
        case 'imageReference':
          return [{ picture: { url: addresses.get(node.identifier) ?? '', alt: node.alt ?? '' } }]
        case 'footnoteReference':
          say('footnote', node)
          return [{ text: `[${node.label ?? node.identifier}]`, ...look }]
        case 'html': {
          if (/^<br\s*\/?>$/i.test(node.value)) return [{ text: '\n', ...look }]
          if (noTags(node.value) === node.value) return [{ text: node.value, ...look }]
          say('html', node)
          return []
        }
        default:
          return go()
      }
    })
  }

  /** A plain address is a link too, unless a sign in the source says that it is only words. */
  function withLinks(text: string, node: Nodes): Span[] {
    const raw = rawOf(node) ?? text
    if (!raw.includes('https://') || raw.includes('\\://')) return [{ text }]
    return text.split(/(https:\/\/[^\s<>\\]*[^\s<>\\.,:;!?'"()*_~])/).flatMap((part, index) => {
      if (!part) return []
      return index % 2 && part.length <= 500 ? [{ text: part, link: part }] : [{ text: part }]
    })
  }

  function linkTo(url: string, node: Nodes): Look {
    if (url.length <= 500 && linkShape.test(url)) return { link: url }
    say('link', node, { detail: url.slice(0, 200) })
    return {}
  }

  /** Words for a part that knows no bold and no links. The address of a link stays, in brackets. */
  function plain(nodes: Nodes[], node: Nodes): string {
    const found = inline(nodes)
    if (found.some((piece) => !('picture' in piece) && Object.keys(piece).length > 1)) {
      say('plain', node)
    }
    return found
      .map((piece, index) => {
        if ('picture' in piece) {
          say('picture', node, { detail: piece.picture.alt, at: blocks.length })
          return piece.picture.alt
        }
        const next = found[index + 1]
        const isLast = !next || 'picture' in next || next.link !== piece.link
        const shown = !piece.link || !isLast || piece.text === piece.link
        return shown ? piece.text : `${piece.text} (${piece.link})`
      })
      .join('')
  }

  // ---------------------------------------------------------------- blocks

  /** Puts a block down. What is over a limit is cut or becomes text, and nothing gets lost. */
  function put(found: Block, node: Nodes) {
    const block = tidyBlock(found)
    if (block) for (const one of fit(block, node)) blocks.push(one)
  }

  function asText(parts: [title: string, text: string], node: Nodes): Block[] {
    say('text', node)
    return parts.flatMap((words, index) =>
      words
        ? fit({ type: 'text', text: [{ text: words, ...(index === 0 && { bold: true }) }] }, node)
        : [],
    )
  }

  function fitSpans(text: RichText, node: Nodes): RichText[] {
    const spans = text.flatMap((span) =>
      pieces(span.text, 5_000).map((words) => ({ ...span, text: words })),
    )
    if (spans.length <= 200) return spans.length > 0 ? [spans] : []
    say('split', node)
    return Array.from({ length: Math.ceil(spans.length / 200) }, (_, index) =>
      spans.slice(index * 200, (index + 1) * 200),
    )
  }

  function fit(block: Block, node: Nodes): Block[] {
    switch (block.type) {
      case 'text':
        return fitSpans(block.text, node).map((text) => ({ type: 'text', text }))
      case 'heading':
        if (!block.text) return []
        return block.text.length > 160 ? asText([block.text, ''], node) : [block]
      case 'list': {
        const items = block.items.flatMap((item) => fitSpans(item, node))
        if (items.length <= 50) return [{ ...block, items }]
        say('split', node)
        return Array.from({ length: Math.ceil(items.length / 50) }, (_, index) => ({
          ...block,
          items: items.slice(index * 50, (index + 1) * 50),
        }))
      }
      case 'quote': {
        const { text, name, about } = block
        const from = [name, about].filter(Boolean).join(', ')
        if (!text) return from ? asText(['', from], node) : []
        if (text.length <= 500 && name.length <= 80 && about.length <= 80) return [block]
        say('text', node)
        return [text, from].flatMap((words) =>
          words ? fit({ type: 'text', text: [{ text: words }] }, node) : [],
        )
      }
      case 'code': {
        if (!block.code) return block.title ? asText([block.title, ''], node) : []
        const title = pieces(block.title, 80)[0] ?? ''
        const codes = pieces(block.code, 20_000, '\n')
        if (title !== block.title || codes.length > 1) say('split', node)
        const rest = block.title.slice(title.length)
        return [
          ...codes.map((code): Block => ({ type: 'code', title, code })),
          ...(rest ? fit({ type: 'text', text: [{ text: rest }] }, node) : []),
        ]
      }
      case 'image': {
        if (block.caption.length <= 200) return [block]
        say('text', node)
        return [
          { ...block, caption: '' },
          ...fit({ type: 'text', text: [{ text: block.caption }] }, node),
        ]
      }
      case 'note': {
        const { title, text } = block
        if (!text) return title ? asText([title, ''], node) : []
        return title.length > 80 || text.length > 500 ? asText([title, text], node) : [block]
      }
      case 'question': {
        const { question, answer } = block
        const isFine = question && answer && question.length <= 160 && answer.length <= 1_000
        return isFine ? [block] : question || answer ? asText([question, answer], node) : []
      }
    }
  }

  function putPicture({ url, alt }: Picture, node: Nodes) {
    const id = /^media:([1-9]\d{0,14})$/.exec(url)
    if (id) put({ type: 'image', mediaId: Number(id[1]), caption: alt }, node)
    else say('picture', node, { detail: alt || url.slice(0, 200), at: blocks.length })
  }

  /** Text, with every picture in it as a block of its own. */
  function putWords(found: Piece[], node: Nodes) {
    let text: Span[] = []
    for (const piece of found) {
      if (!('picture' in piece)) {
        text.push(piece)
        continue
      }
      put({ type: 'text', text }, node)
      text = []
      putPicture(piece.picture, node)
    }
    put({ type: 'text', text }, node)
  }

  function putList(list: List, depth: number) {
    let items: RichText[] = []
    let item: Span[] = []
    const ordered = Boolean(list.ordered)
    const endItem = () => {
      if (plainText(item).trim()) items.push(item)
      item = []
    }
    const endList = () => {
      endItem()
      if (items.length > 0) put({ type: 'list', ordered, items }, list)
      items = []
    }
    const walk = (nodes: ListItem[], level: number) => {
      for (const point of nodes) {
        if (typeof point.checked === 'boolean') say('tasks', point)
        for (const child of point.children) {
          if (child.type === 'list' && level < deepest) {
            say('nested', child)
            endItem()
            walk(child.children, level + 1)
          } else if (child.type === 'paragraph' || child.type === 'heading') {
            if (item.length > 0) item.push({ text: '\n\n' })
            for (const piece of inline(child.children)) {
              if (!('picture' in piece)) {
                item.push(piece)
                continue
              }
              say('cut', child)
              endList()
              putPicture(piece.picture, child)
            }
          } else {
            say('cut', child)
            endList()
            putNode(child, depth + 1)
          }
        }
        endItem()
      }
    }
    if (ordered && (list.start ?? 1) !== 1) say('numbers', list)
    walk(list.children, depth)
    endList()
  }

  const rawOf = (node: Nodes) => {
    const [from, to] = [node.position?.start.offset, node.position?.end.offset]
    if (!file || from === undefined || to === undefined) return null
    return file.source.slice(from, to).replace(/^[ \t]*>[ \t]?/gm, '')
  }

  /** Everything in a quote or a note as plain text, with an empty line between its parts. */
  function wordsOf(nodes: Nodes[], depth = 0): string {
    const parts = nodes.map((node): string => {
      if (node.type === 'paragraph' || node.type === 'heading') return plain(node.children, node)
      if (node.type === 'code' || node.type === 'html') {
        if (node.type === 'code') say('plain', node)
        else if (noTags(node.value) !== node.value) say('html', node)
        return node.type === 'code' ? node.value : noTags(node.value)
      }
      if (node.type === 'thematicBreak' || node.type === 'definition' || depth > deepest) return ''
      if (!('children' in node)) return ''
      say('plain', node)
      if (node.type === 'list') {
        return node.children
          .map((point, index) => {
            const sign = node.ordered ? `${index + 1}. ` : '- '
            return sign + wordsOf(point.children, depth + 1)
          })
          .join('\n')
      }
      if (node.type === 'table') {
        return node.children
          .map((row) => row.children.map((cell) => plain(cell.children, cell)).join(' | '))
          .join('\n')
      }
      return wordsOf(node.children, depth + 1)
    })
    return parts.filter(Boolean).join('\n\n')
  }

  function putQuote(quote: Extract<RootContent, { type: 'blockquote' }>) {
    const [first, ...rest] = quote.children
    const sign =
      first?.type === 'paragraph' &&
      /^\[!([\w-]{1,30})\][+-]?/.exec(rawOf(first) ?? plainStart(first))
    if (sign) return putNote(sign[1]!, first, rest, quote)

    const last = quote.children.at(-1)
    const lastLine =
      last?.type === 'paragraph' &&
      /(?:^|\n)[ \t]*(?:—|–|--)[ \t]*(\S[^\n]*)$/.exec(rawOf(last) ?? plainText(spansOf(last)))
    if (!lastLine) {
      return put({ type: 'quote', text: wordsOf(quote.children), name: '', about: '' }, quote)
    }
    const above = [...quote.children.slice(0, -1), withoutLastLine(last)]
    const [, name, about] = /^((?:\\.|[^\\,])*)(?:,[ \t]*(.*))?$/.exec(lastLine[1]!) ?? []
    const read = (words = '') => (file ? file.phrase(words) : words)
    if (above.every((node) => 'children' in node && node.children.length === 0)) {
      return put({ type: 'quote', text: wordsOf(quote.children), name: '', about: '' }, quote)
    }
    put({ type: 'quote', text: wordsOf(above), name: read(name), about: read(about) }, quote)
  }

  function putNote(sign: string, first: Paragraph, rest: Nodes[], node: Nodes) {
    const [start, ...others] = first.children
    const words = start?.type === 'text' ? start.value.replace(/^\[![^\]]*\][+-]?[ \t]*/, '') : ''
    let nodes: PhrasingContent[] = [
      ...(words ? [{ type: 'text', value: words } as const] : []),
      ...others,
    ]
    let title = ''
    const isOwnLine = words.startsWith('\n') || (!words && others[0]?.type !== 'break')
    if (words && !isOwnLine) {
      // Obsidian writes the title right behind the sign.
      const end = nodes.findIndex((one) => one.type === 'text' && one.value.includes('\n'))
      const line = end === -1 ? nodes : nodes.slice(0, end)
      const cut = end === -1 ? null : (nodes[end] as { value: string }).value
      const at = cut?.indexOf('\n') ?? -1
      title = plain(
        [...line, ...(cut ? [{ type: 'text', value: cut.slice(0, at) } as const] : [])],
        node,
      )
      nodes = cut ? [{ type: 'text', value: cut.slice(at + 1) }, ...nodes.slice(end + 1)] : []
    } else if (nodes[0]?.type === 'text') {
      nodes = [{ type: 'text', value: nodes[0].value.replace(/^\n/, '') }, ...nodes.slice(1)]
    } else if (nodes[0]?.type === 'break') nodes = nodes.slice(1)
    nodes = nodes.filter((one) => one.type !== 'text' || one.value)

    let parts: Nodes[] = [
      ...(nodes.length > 0 ? [{ type: 'paragraph', children: nodes } as const] : []),
      ...rest,
    ]
    if (!title && parts[0]?.type === 'paragraph') {
      const [bold, next, ...more] = parts[0].children
      const isAlone =
        !next || next.type === 'break' || (next.type === 'text' && next.value.startsWith('\n'))
      const hasMore = Boolean(next) || parts.length > 1
      if (bold?.type === 'strong' && isAlone && hasMore) {
        title = plain((bold as Strong).children, node)
        const left: PhrasingContent[] = [
          ...(next?.type === 'text' ? [{ ...next, value: next.value.slice(1) }] : []),
          ...more,
        ]
        parts = [
          ...(left.length > 0 ? [{ type: 'paragraph', children: left } as const] : []),
          ...parts.slice(1),
        ]
      }
    }
    if (isQuestion(sign)) {
      if (!title && parts.length > 1) title = wordsOf([parts.shift()!])
      put({ type: 'question', question: title, answer: wordsOf(parts) }, node)
      return
    }
    const tone = toneOf(sign)
    const text = wordsOf(parts)
    if (!text && title) put({ type: 'note', tone, title: tones[tone].title, text: title }, node)
    else put({ type: 'note', tone, title: title || tones[tone].title, text }, node)
  }

  const spansOf = (node: Paragraph) =>
    inline(node.children).filter((one): one is Span => !('picture' in one))
  const plainStart = (node: Paragraph) => {
    const [start] = node.children
    return start?.type === 'text' ? start.value : ''
  }

  function putNode(node: RootContent, depth = 0) {
    if (depth > deepest) return
    switch (node.type) {
      case 'paragraph':
        return putWords(inline(node.children), node)
      case 'heading':
        if (node.depth !== 2) say('headings', node)
        return put({ type: 'heading', text: oneLine(plain(node.children, node)) }, node)
      case 'list':
        return putList(node, depth)
      case 'blockquote':
        return putQuote(node)
      case 'code':
        return put({ type: 'code', title: titleOf(node.lang, node.meta), code: node.value }, node)
      case 'table':
        say('table', node)
        return put(
          {
            type: 'list',
            ordered: false,
            items: node.children.map((row) =>
              row.children.flatMap((cell, index): Span[] => [
                ...(index > 0 ? [{ text: ' | ' }] : []),
                ...inline(cell.children).map((piece): Span => {
                  if (!('picture' in piece)) return piece
                  say('picture', cell, { detail: piece.picture.alt, at: blocks.length })
                  return { text: piece.picture.alt }
                }),
              ]),
            ),
          },
          node,
        )
      case 'thematicBreak':
        say('line', node)
        return
      case 'html': {
        if (noTags(node.value) !== node.value) say('html', node)
        return put({ type: 'text', text: [{ text: noTags(node.value) }] }, node)
      }
      case 'footnoteDefinition':
        say('footnote', node)
        return put(
          {
            type: 'text',
            text: [{ text: `[${node.label ?? node.identifier}] ${wordsOf(node.children)}` }],
          },
          node,
        )
      case 'definition':
        return
      default:
        // A tree of HTML can have loose words between its blocks.
        return putWords(inline([node]), node)
    }
  }

  for (const node of children) {
    if (blocks.length > mostBlocks) break
    const line = lineOf(node)
    putNode(node)
    if (blocks.length > mostBlocks) {
      problems.push({ kind: 'tooMany', line })
      blocks.length = mostBlocks
      break
    }
  }
  return { blocks, problems }
}

const tags = new Set(
  `a abbr acronym address applet area article aside audio b base bdi bdo big blink blockquote body br
  button canvas caption center cite code col colgroup data datalist dd del details dfn dialog dir div
  dl dt em embed fieldset figcaption figure font footer form frame frameset h1 h2 h3 h4 h5 h6 head
  header hgroup hr html i iframe img input ins kbd label legend li link main map mark marquee math
  menu meta meter nav nobr noframes noscript object ol optgroup option output p param picture pre
  progress q rp rt ruby s samp script search section select slot small source span strike strong style
  sub summary sup svg table tbody td template textarea tfoot th thead time title tr track tt u ul var
  video wbr`.split(/\s+/),
)
/** `vector<int>`, `ssh <user>@host` and `<Button>` look like HTML too, but these are words of the article. */
const noTags = (html: string) =>
  tidyLines(
    html
      .replace(/<!--|--!?>|<[!?][^<>]*>/g, '')
      .replace(/<\/?([a-z][\w:.-]*)[^<>]*>/g, (tag, name: string) => (tags.has(name) ? ' ' : tag)),
  ).replace(/ {2,}/g, ' ')

function titleOf(lang?: string | null, meta?: string | null) {
  const named = /(?:^|\s)title=(?:"(.*)"|'(.*)'|(\S+))/.exec(meta ?? '')
  return named ? (named[1] ?? named[2] ?? named[3] ?? '') : (lang ?? '')
}

function withoutLastLine(node: Paragraph): Paragraph {
  const { children } = node
  for (let at = children.length - 1; at >= 0; at--) {
    const child = children[at]!
    if (child.type === 'break') return { ...node, children: children.slice(0, at) }
    if (child.type === 'text' && child.value.includes('\n')) {
      const value = child.value.slice(0, child.value.lastIndexOf('\n'))
      return { ...node, children: [...children.slice(0, at), { type: 'text', value }] }
    }
  }
  return { ...node, children: [] }
}
