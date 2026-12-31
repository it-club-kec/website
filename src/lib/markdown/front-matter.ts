import type { Article, Problem } from './article'
import { oneLine } from './spans'

type Words = Omit<Article, 'blocks'>
const order = ['title', 'summary', 'theme', 'level', 'link'] as const
const names: Record<string, keyof Words> = {
  ...Object.fromEntries(order.map((name) => [name, name])),
  description: 'summary',
  slug: 'link',
}

const isPlain = (value: string) =>
  /^[\p{L}\p{N}(][^\p{Cc}]*$/u.test(value) &&
  !/: |:$| #/.test(value) &&
  !/^(true|false|null|yes|no|on|off|[\d.:_+-]+)$/i.test(value)

export function writeFrontMatter(article: Words): string {
  const lines = order.flatMap((name) => {
    const value = oneLine(article[name] ?? '')
    if (value) return [`${name}: ${isPlain(value) ? value : JSON.stringify(value)}`]
    // Empty, but there: so a person sees where the title and the summary go.
    const isWanted = article[name] !== undefined && (name === 'title' || name === 'summary')
    return isWanted ? [`${name}:`] : []
  })
  return lines.length > 0 ? `---\n${lines.join('\n')}\n---\n` : ''
}

function readValue(first: string, more: string[]): string {
  const rest = more.map((line) => line.trim())
  if (/^[|>][+-]?\d?$/.test(first)) return rest.join(' ').trim()
  const value = [first, ...rest].join(' ').trim()
  const double = /^("(?:[^"\\]|\\.)*")\s*(?:#.*)?$/.exec(value)
  if (double) {
    try {
      return String(JSON.parse(double[1]!))
    } catch {
      return double[1]!.slice(1, -1)
    }
  }
  const single = /^'((?:[^']|'')*)'\s*(?:#.*)?$/.exec(value)
  if (single) return single[1]!.replaceAll("''", "'")
  return value.replace(/\s#.*$/, '').trim()
}

/** The lines between two `---` at the top. Only simple ones: a name, a colon and words. */
export function readFrontMatter(text: string) {
  const words: Words = {}
  const problems: Problem[] = []
  const none = { words, problems, body: text, lines: 0 }
  if (!/^---[ \t]*\n/.test(text)) return none
  const all = text.split('\n')
  const end = all.findIndex((line, index) => index > 0 && /^(---|\.\.\.)[ \t]*$/.test(line))
  const inside = all.slice(1, end)
  if (end === -1 || !inside.every((line) => /^(\s*$|\s*#|[\w-]+:(\s|$)|\s|-\s)/.test(line))) {
    return none
  }
  const starts = inside.flatMap((line, index) => (/^[\w-]+:/.test(line) ? [index] : []))
  starts.forEach((start, index) => {
    const [, key = '', first = ''] = /^([\w-]+):(.*)$/.exec(inside[start]!) ?? []
    const known = key.toLowerCase()
    if (!Object.hasOwn(names, known)) {
      problems.push({ kind: 'about', line: start + 2, detail: key })
      return
    }
    const more = inside.slice(start + 1, starts[index + 1])
    words[names[known]!] ??= oneLine(readValue(first.trim(), more))
  })
  return { words, problems, body: all.slice(end + 1).join('\n'), lines: end + 1 }
}
