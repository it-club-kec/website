import type { CoverKey } from '@/components/art/cover-keys'
import type { Block, RichText } from '@/lib/blocks'
import type { PostKind } from './post'

/** What the pages, the forms and the server know about writing. It has no Zod, because the browser gets it. */

export const postStates = ['draft', 'in_review', 'changes', 'published'] as const
export type PostState = (typeof postStates)[number]

export const kindWords = {
  guide: { one: 'guide', path: '/guides', staffPath: '/dashboard/guides' },
  article: { one: 'article', path: '/blog', staffPath: '/dashboard/blog' },
} as const satisfies Record<PostKind, unknown>

export const themes = {
  guide: ['code', 'design', 'events'],
  article: ['story', 'news', 'how-to', 'interview', 'opinion'],
} as const satisfies Record<PostKind, readonly string[]>

export const levels = ['all', 'beginner', 'intermediate', 'advanced'] as const
export type Level = (typeof levels)[number]

/** What the form holds. Blocks are JSON text and `coverId` is '' without a picture. */
/** Work that nobody waits for is saved by itself. What visitors see or a reviewer reads needs a button. */
export const savesItself = (state: PostState) => state === 'draft' || state === 'changes'

export type PostWords = {
  title: string
  summary: string
  slug: string
  theme: string
  level: Level
  coverKey: CoverKey
  coverId: string
  blocks: string
}

const plain = (text: RichText) => text.map((span) => span.text).join('')

function wordsOf(block: Block): string {
  switch (block.type) {
    case 'text':
      return plain(block.text)
    case 'list':
      return block.items.map(plain).join(' ')
    case 'image':
      return block.caption
    case 'code':
      return block.code
    case 'note':
      return `${block.title} ${block.text}`
    case 'question':
      return `${block.question} ${block.answer}`
    default:
      return block.text
  }
}

/** At 200 words a minute, and at least one. */
export function readingMinutes(blocks: Block[]) {
  const words = blocks.map(wordsOf).join(' ').split(/\s+/).filter(Boolean).length
  return Math.min(120, Math.max(1, Math.round(words / 200)))
}

/** What a draft may miss and a page on the site may not, by the name of the field. */
export function missingParts({
  kind,
  summary,
  blocks,
}: {
  kind: PostKind
  summary: string
  blocks: Block[]
}): Record<string, string> {
  return {
    ...(!summary.trim() && {
      summary: 'Write this first. It stands on the card and in the search.',
    }),
    ...(blocks.length === 0 && {
      blocks: kind === 'guide' ? 'Add a step or some text first.' : 'Write some text first.',
    }),
  }
}
