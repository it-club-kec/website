import type { Block } from '@/lib/blocks'

/** One guide or article without its place in the database. Theme, level and link are only words here. */
export type Article = {
  title?: string
  summary?: string
  theme?: string
  level?: string
  link?: string
  blocks: Block[]
}

/** What an article cannot keep, and the words for the person who brought it. */
export const problemWords = {
  headings: 'Headings have one size here.',
  plain: 'Bold, links and code are plain words in this part.',
  html: 'HTML tags were taken out. The words between them are still there. To write about a tag, put it between ` signs.',
  table: 'A table became a list.',
  footnote: 'A footnote became normal text.',
  crossed: 'Crossed out words are normal words now.',
  link: 'This link does not work here, so only its words are left.',
  picture: 'Add this picture yourself.',
  nested: 'A list inside a list became one list.',
  cut: 'A list was cut in two, because something else stood in it.',
  numbers: 'Numbered lists start at 1 here.',
  tasks: 'Check boxes became normal points.',
  line: 'A line between two parts was left out.',
  split: 'This part was too long, so it is in pieces now.',
  text: 'This part became normal text, because it did not fit.',
  about: 'We do not use this line from the top of the file.',
  tooMany: 'The article has more than 300 parts. Everything from here on is missing.',
  tooBig: 'This is too long to read. Split it in two.',
} as const

export type ProblemKind = keyof typeof problemWords
export type Problem = {
  kind: ProblemKind
  /** The line in the text, from 1. */
  line: number
  /** Such as the address of a link. */
  detail?: string
  /** Of a picture: how many blocks stand before it. */
  at?: number
}

/** With one of these, words are missing. Do not save the article before a person agreed. */
export const isSerious = ({ kind }: Problem) => kind === 'tooMany' || kind === 'tooBig'
