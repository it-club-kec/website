import type { ShownBlock } from '@/lib/blocks-shown'
import type { RichText } from '@/lib/blocks'

/**
 * Words that beginners may not know. The first time one stands in a guide or an article, the page explains it
 * when somebody points at it. Big and small letters count. One or two short sentences, no other hard words.
 */
const words: Record<string, string> = {
  API: 'A door that one program opens for others, so they can ask it for data.',
  branch: 'Your own copy of a project, where you can try things without breaking the original.',
  commit: 'A saved step of your work, with a short note about what changed.',
  console: 'A hidden part of the browser where websites write notes for the people who build them.',
  CSS: 'The language that gives a web page its colors, sizes and layout.',
  'developer tools':
    'Tools inside every browser that show how a web page is made. People who build websites use them.',
  Git: 'A program that remembers every version of your files, so you can always go back.',
  GitHub: 'A website where people keep their code and work on it together.',
  HTML: 'The language that web pages are written in. It says what is a headline, a text or a picture.',
  IDLE: 'A simple program for writing and running Python. It comes with Python, so you have it already.',
  JavaScript: 'The programming language that makes web pages react to what you do.',
  ports: 'Numbered doors of a computer. Each program that talks to the outside uses one.',
  Python: 'A programming language that reads almost like English. Many people start with it.',
  repository: 'The folder of a project on GitHub, with all its files and their history.',
  server: 'A computer that is always on and sends pages or data to others when they ask.',
  Shell:
    'The window where your program runs. It shows what the program says, and you type your answers there.',
  terminal: 'A window where you type commands for your computer instead of clicking.',
}

const longestFirst = Object.keys(words).sort((a, b) => b.length - a.length)
const known = new RegExp(
  `(?<![\\p{L}\\p{N}_./-])(${longestFirst.join('|')})(?![\\p{L}\\p{N}_/-]|\\.\\w)`,
  'gu',
)

/** A piece of text that can carry an explanation. Only pages have it, it is never saved. */
export type Explained = RichText[number] & { explain?: string }

function explainText(text: RichText, seen: Set<string>): Explained[] {
  return text.flatMap((span) => {
    if (span.link || span.code) return [span]
    const pieces: Explained[] = []
    let from = 0
    for (const { 0: word, index } of span.text.matchAll(known)) {
      if (seen.has(word)) continue
      seen.add(word)
      if (index > from) pieces.push({ ...span, text: span.text.slice(from, index) })
      pieces.push({ ...span, text: word, explain: words[word] })
      from = index + word.length
    }
    if (from === 0) return [span]
    if (from < span.text.length) pieces.push({ ...span, text: span.text.slice(from) })
    return pieces
  })
}

/** Each word once, where it comes first. Headings, code and links stay as they are. */
export function withExplanations(blocks: ShownBlock[]): ShownBlock[] {
  const seen = new Set<string>()
  return blocks.map((block) => {
    if (block.type === 'text') return { ...block, text: explainText(block.text, seen) }
    if (block.type === 'list')
      return { ...block, items: block.items.map((item) => explainText(item, seen)) }
    return block
  })
}
