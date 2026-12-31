import type { List, Paragraph, PhrasingContent, RootContent, Text } from 'mdast'
import { gfmToMarkdown } from 'mdast-util-gfm'
import { toMarkdown as print, type Options } from 'mdast-util-to-markdown'
import type { Block, RichText } from '@/lib/blocks'
import type { Article } from './article'
import { writeFrontMatter } from './front-matter'
import { tones } from './notes'
import type { Span } from './spans'
import { tidyBlock } from './tidy'

const { extensions } = gfmToMarkdown()
const options: Options = {
  handlers: {
    // Reading makes a link of a plain address, so one that is only words gets a sign.
    text: (node: Text, _, state, info) => {
      const safe = state.safe(node.value, info)
      return state.stack.includes('link') ? safe : safe.replaceAll('https://', 'https\\://')
    },
  },
  bullet: '-',
  bulletOther: '*',
  emphasis: '*',
  strong: '*',
  listItemIndent: 'one',
  extensions: extensions!.filter(({ unsafe }) => !unsafe?.some((one) => one.character === '@')),
}

const lines = (text: string): PhrasingContent[] =>
  text
    .split('\n')
    .flatMap((line, index): PhrasingContent[] => [
      ...(index > 0 ? [{ type: 'break' } as const] : []),
      ...(line ? [{ type: 'text', value: line } as const] : []),
    ])

/** Neighbors with the same look go into one pair of signs. */
function nest(spans: Span[], order: ('link' | 'bold' | 'italic')[]): PhrasingContent[] {
  const [look, ...rest] = order
  if (!look) {
    return spans.flatMap(({ text, code }) =>
      code ? [{ type: 'inlineCode', value: text } as const] : lines(text),
    )
  }
  const groups: Span[][] = []
  for (const span of spans) {
    const last = groups.at(-1)
    if (last && last[0]![look] === span[look]) last.push(span)
    else groups.push([span])
  }
  return groups.flatMap((group): PhrasingContent[] => {
    const children = nest(group, rest)
    if (!group[0]![look]) return children
    if (look === 'link') {
      // What is in a link holds no link, and `nest` never makes one.
      return [{ type: 'link', url: group[0]!.link!, children: children as never }]
    }
    return [{ type: look === 'bold' ? 'strong' : 'emphasis', children }]
  })
}

const paragraph = (text: RichText): Paragraph => ({
  type: 'paragraph',
  children: nest(text, ['link', 'bold', 'italic']),
})
const phrase = (text: string) =>
  print({ type: 'paragraph', children: lines(text) }, options).trimEnd()

const quoted = (text: string) =>
  text
    .split('\n')
    .map((line) => (line ? `> ${line}` : '>'))
    .join('\n')
const parts = (text: string) => text.split('\n\n').map(phrase).join('\n\n')

/** A line that starts like the name below a quote, but belongs to its words. */
const notAName = (text: string) =>
  text
    .replace(/^([—–])/gm, (dash) => (dash === '—' ? '&mdash;' : '&ndash;'))
    .replace(/^--/gm, '\\--')

function fence({ title, code }: { title: string; code: string }) {
  const longest = Math.max(2, ...(code.match(/`+/g) ?? []).map((run) => run.length))
  const signs = '`'.repeat(longest + 1)
  const safe = title.replace(/[&`"\\]/g, (sign) => `&#${sign.charCodeAt(0)};`)
  const info = /^[\p{L}\p{N}][\p{L}\p{N}.+#/-]*$/u.test(title) ? title : `text title="${safe}"`
  return `${signs}${title && info}\n${code}\n${signs}`
}

function nodeOf(block: Block): RootContent {
  /** Text that is Markdown already. The printer leaves `html` as it is. */
  const ready = (value: string): RootContent => ({ type: 'html', value })
  switch (block.type) {
    case 'text':
      return paragraph(block.text)
    case 'heading':
      return { type: 'heading', depth: 2, children: lines(block.text) }
    case 'list':
      return {
        type: 'list',
        ordered: block.ordered,
        spread: false,
        children: block.items.map((item) => ({
          type: 'listItem',
          spread: false,
          children: [paragraph(item)],
        })),
      } satisfies List
    case 'code':
      return ready(fence(block))
    case 'image':
      return {
        type: 'paragraph',
        children: [{ type: 'image', url: `media:${block.mediaId}`, alt: block.caption }],
      }
    case 'quote': {
      const name = phrase(block.name).replaceAll(',', '\\,')
      const about = block.about && `, ${phrase(block.about)}`
      const from = name || about ? `\n\n— ${name}${about}` : ''
      return ready(quoted(notAName(parts(block.text)) + from))
    }
    case 'note': {
      const { sign, title } = tones[block.tone]
      const own = block.title === title ? '' : `**${phrase(block.title)}**\n\n`
      return ready(quoted(`[!${sign}]\n${own}${parts(block.text)}`))
    }
    case 'question':
      return ready(quoted(`[!QUESTION]\n**${phrase(block.question)}**\n\n${parts(block.answer)}`))
  }
}

/** The article as one Markdown file. `fromMarkdown` makes the same article of it. */
export function toMarkdown({ blocks, ...words }: Article): string {
  const children = blocks.flatMap((block) => {
    const tidy = tidyBlock(block)
    return tidy ? [nodeOf(tidy)] : []
  })
  const top = writeFrontMatter(words)
  const text = children.length > 0 ? print({ type: 'root', children }, options) : ''
  return [top, text].filter(Boolean).join('\n')
}
