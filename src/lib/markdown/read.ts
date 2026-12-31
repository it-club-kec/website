import { fromMarkdown as parse } from 'mdast-util-from-markdown'
import { gfmFromMarkdown } from 'mdast-util-gfm'
import { gfm } from 'micromark-extension-gfm'
import type { Nodes } from 'mdast'
import { storable } from '@/lib/storable'
import type { Article, Problem } from './article'
import { readFrontMatter } from './front-matter'
import { oneLine } from './spans'
import { toBlocks } from './to-blocks'

type Read = Article & { problems: Problem[] }

/** More than the longest article that we take. */
const mostSigns = 600_000
/** Outside of code. The parser reads some lines again for every line after them. */
const mostLines = 5_000
const mostLinesTogether = 2_000

/** Without the part that makes links of plain addresses: it changes words that somebody escaped. */
const extensions = [
  gfm(),
  { disable: { null: ['emailAutolink', 'protocolAutolink', 'wwwAutolink'] } },
]
const mdastExtensions = gfmFromMarkdown().filter((extension) => !extension.transforms)
const tree = (text: string) => parse(text, { extensions, mdastExtensions })

/**
 * Some signs in one paragraph, or many parts inside each other, keep the parser busy for minutes.
 * Nobody writes 2,000 of them in one paragraph, so such a text is not read at all.
 */
function isTooMuch(text: string) {
  let signs = 0
  let [lines, together] = [0, 0]
  /** Rows of ` with another length. For each one the parser looks through all the rest. */
  const ticks = new Set<number>()
  let fence: RegExp | null = null
  for (const line of text.split('\n')) {
    if (fence) {
      if (fence.test(line)) fence = null
      continue
    }
    const opens = /^ {0,3}(?:(`{3,})[^`]*|(~{3,}).*)$/.exec(line)
    if (opens) {
      const sign = opens[1] ?? opens[2]!
      fence = new RegExp(`^ {0,3}${sign[0]}{${sign.length},}[ \\t]*$`)
      signs = 0
      together = 0
      ticks.clear()
      continue
    }
    together = line.trim() ? together + 1 : 0
    if (++lines > mostLines || together > mostLinesTogether) return true
    if (/^(?:[ \t]*(?:[-+*>]|\d{1,9}[.)])){100}/.test(line)) return true
    if (/^[ \t]{200,}[-+*>\d]/.test(line)) return true
    if (!line.trim()) ticks.clear()
    for (const [row] of line.matchAll(/`+/g)) ticks.add(row.length)
    if (ticks.size > 50) return true
    if (!line.trim() || /^ {0,3}[-+*] +\S/.test(line)) signs = 0
    signs += line.match(/[*_~[\]]/g)?.length ?? 0
    if (signs > 2_000) return true
  }
  return false
}

const textOf = (node: Nodes): string =>
  'value' in node ? node.value : 'children' in node ? node.children.map(textOf).join('') : ''
const phrase = (words: string) => oneLine(textOf(tree(words)))

/**
 * Reads a Markdown file, with or without lines about it at the top. A file never makes it fail:
 * what we cannot keep is in `problems`. `hasTitle: false` is for texts whose title is not part of
 * them, so a large heading at the top stays a heading.
 */
export function fromMarkdown(text: string, { hasTitle = true } = {}): Read {
  const tooBig: Read = { blocks: [], problems: [{ kind: 'tooBig', line: 1 }] }
  if (text.length > mostSigns) return tooBig
  const source = storable(text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'))
  const { words, body, lines, problems } = readFrontMatter(source)
  if (isTooMuch(body)) return tooBig
  const { children } = tree(body)
  const first = children[0]
  if (hasTitle && !words.title && first?.type === 'heading' && first.depth === 1) {
    words.title = oneLine(textOf(first))
    children.shift()
  }
  const found = toBlocks(children, { source: body, linesBefore: lines, phrase })
  return { ...words, blocks: found.blocks, problems: [...problems, ...found.problems] }
}
