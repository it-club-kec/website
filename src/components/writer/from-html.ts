import type { ListItem, PhrasingContent, RootContent, TableCell } from 'mdast'
import { toBlocks } from '@/lib/markdown/to-blocks'

const skipped = new Set(
  'SCRIPT STYLE HEAD META LINK TITLE TEMPLATE NOSCRIPT SVG OBJECT IFRAME BUTTON INPUT SELECT TEXTAREA'.split(
    ' ',
  ),
)
const blockTags =
  'address,article,aside,blockquote,dd,div,dl,dt,figcaption,figure,footer,form,h1,h2,h3,h4,h5,h6,header,hr,li,main,nav,ol,p,pre,section,table,ul'
const deepest = 100

const isElement = (node: Node): node is HTMLElement => node.nodeType === 1
const styleOf = (element: Element) => (element.getAttribute('style') ?? '').toLowerCase()
const wrap = (type: 'strong' | 'emphasis', children: PhrasingContent[]): PhrasingContent[] => [
  { type, children },
]

/** Google Docs sends every link through its own page. */
function addressOf(link: Element) {
  const href = link.getAttribute('href') ?? ''
  const real = /^https:\/\/www\.google\.com\/url\?/.test(href)
    ? new URL(href).searchParams.get('q')
    : null
  return real ?? href
}

function inline(nodes: Iterable<Node>, depth = 0): PhrasingContent[] {
  return [...nodes].flatMap((node): PhrasingContent[] => {
    if (node.nodeType === 3) {
      const value = (node.textContent ?? '').replace(/[\s\u00a0]+/g, ' ')
      return value ? [{ type: 'text', value }] : []
    }
    if (!isElement(node) || skipped.has(node.tagName.toUpperCase())) return []
    if (depth > deepest) return [{ type: 'text', value: node.textContent ?? '' }]
    const [tag, style] = [node.tagName, styleOf(node)]
    // Word writes the sign of a point into the words.
    if (/mso-list:\s*ignore/.test(style)) return []
    if (tag === 'BR') return [{ type: 'break' }]
    if (tag === 'IMG') {
      return [
        { type: 'image', url: node.getAttribute('src') ?? '', alt: node.getAttribute('alt') ?? '' },
      ]
    }
    if (/^(CODE|KBD|SAMP|TT)$/.test(tag)) {
      const value = (node.textContent ?? '').replace(/[\s\u00a0]+/g, ' ')
      return value.trim() ? [{ type: 'inlineCode', value }] : []
    }
    let children = inline(node.childNodes, depth + 1)
    const weight = /font-weight:\s*(\w+)/.exec(style)?.[1]
    const isBold = weight ? /bold|[6-9]00/.test(weight) : /^(B|STRONG)$/.test(tag)
    const slant = /font-style:\s*(\w+)/.exec(style)?.[1]
    const isItalic = slant ? /italic|oblique/.test(slant) : /^(I|EM)$/.test(tag)
    if (isItalic) children = wrap('emphasis', children)
    if (isBold) children = wrap('strong', children)
    if (/^(S|DEL|STRIKE)$/.test(tag)) children = [{ type: 'delete', children }]
    if (tag === 'A' && node.hasAttribute('href')) {
      return [{ type: 'link', url: addressOf(node), children: children as never }]
    }
    return children
  })
}

/** Word has no lists, only lines that look like points. */
const wordPoint = (element: Element) => /mso-list:\s*l\d+ level\d/.test(styleOf(element))

function flow(nodes: Iterable<Node>, depth = 0): RootContent[] {
  const done: RootContent[] = []
  let words: Node[] = []
  const endWords = () => {
    const children = inline(words)
    // Two new lines in a row are how some sites make a new part.
    let part: PhrasingContent[] = []
    const end = () => {
      if (part.some((one) => one.type !== 'break')) done.push({ type: 'paragraph', children: part })
      part = []
    }
    children.forEach((one, index) => {
      if (one.type === 'break' && children[index + 1]?.type === 'break') end()
      else part.push(one)
    })
    end()
    words = []
  }
  for (const node of nodes) {
    const isPart =
      isElement(node) && (node.matches(blockTags) || node.querySelector(blockTags) !== null)
    if (!isPart || depth > deepest) {
      words.push(node)
      continue
    }
    endWords()
    if (skipped.has(node.tagName.toUpperCase())) continue
    if (wordPoint(node)) {
      const sign = [...node.querySelectorAll('[style]')].find((one) =>
        /mso-list:\s*ignore/i.test(styleOf(one)),
      )
      const ordered = /^\s*\(?\w{1,3}[.)]/.test(sign?.textContent ?? '')
      const point: ListItem = {
        type: 'listItem',
        children: [{ type: 'paragraph', children: inline(node.childNodes) }],
      }
      const last = done.at(-1)
      if (last?.type === 'list' && last.data && last.ordered === ordered) last.children.push(point)
      else done.push({ type: 'list', ordered, children: [point], data: {} })
      continue
    }
    done.push(...partOf(node, depth + 1))
  }
  endWords()
  return done
}

function partOf(node: HTMLElement, depth: number): RootContent[] {
  const title = /^H([1-6])$/.exec(node.tagName)
  if (title) {
    const size = Math.max(2, Number(title[1])) as 2 | 3 | 4 | 5 | 6
    return [{ type: 'heading', depth: size, children: inline(node.childNodes) }]
  }
  switch (node.tagName) {
    case 'UL':
    case 'OL':
      return [
        {
          type: 'list',
          ordered: node.tagName === 'OL',
          start: Number(node.getAttribute('start') ?? 1),
          children: [...node.children].map((point) => ({
            type: 'listItem',
            children: flow(point.tagName === 'LI' ? point.childNodes : [point], depth) as never,
          })),
        },
      ]
    case 'PRE': {
      const lang = /language-([\w+#-]+)/.exec(node.innerHTML)?.[1]
      const code = node.cloneNode(true) as HTMLElement
      for (const line of code.querySelectorAll('br')) line.replaceWith('\n')
      return [{ type: 'code', lang, value: (code.textContent ?? '').replace(/\n$/, '') }]
    }
    case 'BLOCKQUOTE':
      return [{ type: 'blockquote', children: flow(node.childNodes, depth) as never }]
    case 'HR':
      return [{ type: 'thematicBreak' }]
    case 'TABLE': {
      const rows = [...(node as HTMLTableElement).rows]
      // A table with one cell is only a frame.
      if (rows.length === 1 && rows[0]!.cells.length === 1) {
        return flow(rows[0]!.cells[0]!.childNodes, depth)
      }
      return [
        {
          type: 'table',
          children: rows.map((row) => ({
            type: 'tableRow',
            children: [...row.cells].map((cell): TableCell => ({
              type: 'tableCell',
              children: inline(cell.childNodes),
            })),
          })),
        },
      ]
    }
    default:
      return flow(node.childNodes, depth)
  }
}

/**
 * Reads what somebody copied in Google Docs, Word or on a website. It keeps and loses the same things
 * as a Markdown file. The browser loads nothing of it: a page from `DOMParser` is never shown.
 */
export function fromHtml(html: string) {
  const { body } = new DOMParser().parseFromString(html, 'text/html')
  return toBlocks(flow(body.childNodes))
}
