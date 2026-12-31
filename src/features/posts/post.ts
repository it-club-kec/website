import type { ShownBlock } from '@/lib/blocks-shown'
import type { Picture } from '@/lib/picture'

export type PostKind = 'guide' | 'article'

export type PostSummary = {
  id: number
  slug: string
  title: string
  summary: string
  theme: string
  /** For guides. An article is always 'all'. */
  level: string
  readingMinutes: number
  author: string
  /** Written by somebody from outside the club team. */
  isByCommunity: boolean
  publishedAt: string
  /** When its words changed. For a planned post it is the moment it came online. */
  changedAt: string
  cover: Picture
}

export type Post = PostSummary & { blocks: ShownBlock[] }

export const laterOf = (one: string, other: string) =>
  Date.parse(one) > Date.parse(other) ? one : other

/** 'how-to' is shown as 'How to'. */
export const themeName = (theme: string) =>
  theme.charAt(0).toUpperCase() + theme.slice(1).replaceAll('-', ' ')

/** 'beginner' is shown as 'Beginner'. */
export const levelName = (level: string) => (level === 'all' ? 'All levels' : themeName(level))

/** For search engines: the summary alone can be five words, so it also says what this is. */
export const postDescription = ({ summary, level }: PostSummary, kind: PostKind) => {
  const what =
    kind === 'article'
      ? 'An article'
      : level === 'all'
        ? 'A guide'
        : `${/^[aei]/.test(level) ? 'An' : 'A'} ${level} guide`
  return `${summary} ${what} from KEC IT Club.`.trim()
}
