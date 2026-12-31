import 'server-only'
import { z } from 'zod'
import { describePicture } from '@/features/media/actions'
import { sitePictures } from '@/features/media/queries'
import { savePost } from '@/features/posts/actions'
import { kindWords, levels, themes } from '@/features/posts/draft'
import { noteKinds } from '@/features/posts/review'
import { addNote, changeNote } from '@/features/posts/review-actions'
import { notesOf } from '@/features/posts/review-queries'
import { postToReview, staffPosts, writers, type EditedPost } from '@/features/posts/staff-queries'
import { aiTool, done, readAgain, ToolProblem } from '@/lib/ai/tool'
import type { Staff } from '@/lib/auth/staff'
import type { Block } from '@/lib/blocks'
import { siteLink } from '@/lib/links'
import {
  fromMarkdown,
  isSerious,
  keepIds,
  problemWords,
  toMarkdown,
  type ProblemKind,
} from '@/lib/markdown'
import { makeSlug } from '@/lib/slug'

const id = z.int().positive()
const kind = z.enum(['guide', 'article'])
const version = z.int().positive().describe('From your last read of it.')

const editorLink = ({ kind, id }: Pick<EditedPost, 'kind' | 'id'>) =>
  siteLink(`${kindWords[kind].staffPath}/${id}`)
const reviewLink = (post: number) => siteLink(`/dashboard/review/${post}`)
const blocksOf = ({ words }: EditedPost) => JSON.parse(words.blocks) as Block[]

async function find(staff: Staff, post: number) {
  const found = await postToReview(staff, post)
  if (!found) throw new ToolProblem('There is no such text for you. `posts_list` shows them.')
  return found
}

const words = {
  title: z.string().max(300).optional(),
  summary: z.string().max(600).optional().describe('One or two sentences for the card.'),
  slug: z.string().max(200).optional().describe('The end of its address, like your-first-ctf.'),
  theme: z
    .enum([...themes.guide, ...themes.article])
    .optional()
    .describe(`Guides: ${themes.guide.join(', ')}. Articles: ${themes.article.join(', ')}.`),
  level: z.enum(levels).optional(),
}
const markdown = z
  .string()
  .max(50_000)
  .describe(
    'The whole text. Headings with ##, lists, **bold**, links, code blocks, > quotes and > [!NOTE] boxes. A picture is ![caption](media:ID) with an ID from `pictures_list`. No HTML and no tables.',
  )

const tooMuch: Partial<Record<ProblemKind, string>> = {
  tooMany: 'A text can have at most 300 parts, such as paragraphs and headings. Split it in two.',
  tooBig:
    'It is too much to read: at most 5,000 lines outside of code, 2,000 lines without an empty line, few signs like * and _ in one part, and code marks of a few lengths. Use shorter parts or split it in two.',
}

function read(text: string) {
  const { problems, ...article } = fromMarkdown(text)
  const serious = problems.find(isSerious)
  if (serious) throw new ToolProblem(`Nothing was saved. ${tooMuch[serious.kind]}`)
  return { article, changed: problems.map((one) => `Line ${one.line}: ${problemWords[one.kind]}`) }
}

const notADraft: Record<string, string> = {
  published: 'It is published. Only a person can change it now, in the dashboard.',
  in_review: 'It waits for a review, so it stays as it is.',
  changes: 'It came back from the review. The person works on it in the editor, next to the notes.',
}

/** The database refuses the same. This finds the words for it. */
async function ownDraft(staff: Staff, post: number, known: number) {
  const found = await find(staff, post)
  if (found.author !== staff.userId) {
    throw new ToolProblem('Somebody else wrote it. You can only change drafts of your person.')
  }
  const reason = notADraft[found.state]
  if (reason) throw new ToolProblem(`${reason} Nothing was saved. ${editorLink(found)}`)
  if (found.version !== known) throw new ToolProblem(readAgain)
  return found
}

export const postTools = [
  aiTool({
    name: 'posts_list',
    title: 'List guides or articles',
    right: writers.right,
    kind: 'read',
    about:
      'Guides or articles, what was changed last comes first. Somebody who only writes gets their own, a reviewer gets all. Use `show: "review"` for what waits for a review.',
    input: z.strictObject({
      kind,
      show: z.enum(['published', 'draft', 'review', 'changes', 'trash']).optional(),
      before: z.string().max(100).optional().describe('`next` of the answer before.'),
    }),
    run: async ({ values, staff }) => {
      const { rows, next } = await staffPosts({ staff, ...values })
      const posts = rows.map((row) => ({
        ...{ id: row.id, title: row.title, slug: row.slug, state: row.state },
        ...{ changedAt: row.updated_at, publishedAt: row.published_at },
      }))
      return { next, content: { posts } }
    },
  }),
  aiTool({
    name: 'post_read',
    title: 'Read a guide or article',
    right: writers.right,
    kind: 'read',
    about:
      'One guide or article as Markdown, with its state, its version and the notes of the review. `parts` numbers its parts for `note_add`.',
    input: z.strictObject({ id }),
    run: async ({ values, staff }) => {
      const post = await find(staff, values.id)
      const { title, summary, theme, level, slug: link } = post.words
      const blocks = blocksOf(post)
      const { asked, notes } = await notesOf(staff, post)
      const isYours = post.author === staff.userId
      const mayNote = staff.rights.includes('publish') && post.state === 'in_review'
      return {
        ...{ id: post.id, kind: post.kind, state: post.state, version: post.version, isYours },
        mayChange: isYours && post.state === 'draft' && staff.rights.includes('write'),
        link: mayNote ? reviewLink(post.id) : editorLink(post),
        content: {
          markdown: toMarkdown({ title, summary, theme, level, link, blocks }),
          askedForChanges: asked?.words,
          notes: notes.map((note) => ({
            ...{ id: note.id, part: note.block?.id ?? null, kind: note.kind, words: note.words },
            ...{ better: note.better, answer: note.answer, mayChange: note.canChange },
          })),
          ...(mayNote && {
            parts: blocks.map((block) => ({
              part: block.id,
              starts: toMarkdown({ blocks: [block] }).slice(0, 60),
            })),
          }),
        },
      }
    },
  }),
  aiTool({
    name: 'post_create',
    title: 'Start a guide or article',
    right: 'write',
    kind: 'free',
    about:
      'Saves a new guide or article as a draft of your person. Nobody else sees it on the site. It does not send it for review and does not publish it: give the person the link.',
    input: z.strictObject({ kind, ...words, markdown }),
    run: async ({ values: { kind, markdown, ...typed }, staff }) => {
      const { article, changed } = read(markdown)
      const title = typed.title ?? article.title ?? ''
      const saved = await done(
        savePost({
          ...{ id: null, version: 0, kind, title, writer: staff.userId },
          summary: typed.summary ?? article.summary ?? '',
          slug: typed.slug ?? article.link ?? makeSlug(title),
          theme: typed.theme ?? article.theme ?? themes[kind][0],
          level: (typed.level ?? article.level ?? 'all') as (typeof levels)[number],
          coverKey: kind === 'guide' ? 'how-to-color' : 'story-color',
          ...{ coverId: '', blocks: JSON.stringify(article.blocks) },
          ...{ then: 'save', quiet: true, opened: 'draft' },
        }),
      )
      const { id, version, state } = saved
      return { id, version, state, link: editorLink({ kind, id }), changedWhileReading: changed }
    },
  }),
  aiTool({
    name: 'post_change',
    title: 'Change a draft',
    right: 'write',
    kind: 'free',
    about:
      'Changes a draft of your person. Send only what changes. `markdown` replaces the whole text, so read it first and keep what should stay. It refuses what is published or in review.',
    input: z.strictObject({ id, version, ...words, markdown: markdown.optional() }),
    run: async ({ values: { id, version, markdown, ...typed }, staff }) => {
      const post = await ownDraft(staff, id, version)
      const before = blocksOf(post)
      const { article, changed } =
        markdown === undefined ? { article: { blocks: before }, changed: [] } : read(markdown)
      const top: Omit<ReturnType<typeof fromMarkdown>, 'problems'> = article
      const { words: old, kind } = post
      const saved = await savePost({
        ...{ id, version, kind, writer: staff.userId },
        title: typed.title ?? top.title ?? old.title,
        summary: typed.summary ?? top.summary ?? old.summary,
        slug: typed.slug ?? top.link ?? old.slug,
        theme: typed.theme ?? top.theme ?? old.theme,
        level: (typed.level ?? top.level ?? old.level) as (typeof levels)[number],
        ...{ coverKey: old.coverKey, coverId: old.coverId },
        blocks: JSON.stringify(keepIds(before, article.blocks)),
        ...{ then: 'save', quiet: true, opened: 'draft' },
      })
      // Somebody can publish it or save it between the two steps. Then nothing was written.
      if (!saved.ok || !saved.data.saved) await ownDraft(staff, id, version)
      const now = await done(Promise.resolve(saved))
      if (!now.saved) throw new ToolProblem(readAgain)
      return {
        ...{ id, version: now.version, state: now.state, link: editorLink(post) },
        changedWhileReading: changed,
      }
    },
  }),
  aiTool({
    name: 'note_add',
    title: 'Leave a review note',
    right: 'publish',
    kind: 'free',
    about:
      'Leaves a note on a text that waits for a review. The writer sees it only after the person presses "Ask for changes" in the dashboard.',
    input: z.strictObject({
      id: id.describe('Of the guide or article.'),
      version,
      part: id.nullable().describe('From `parts` of `post_read`. Null is about the whole text.'),
      kind: z.enum(noteKinds).describe('fix: has to change. idea: could be better. great: praise.'),
      words: z.string().max(1_000),
      better: z.string().max(5_000).default('').describe('Better words for the whole part.'),
    }),
    run: async ({ values: { part, ...note }, staff }) => {
      const block = part && blocksOf(await find(staff, note.id)).find(({ id }) => id === part)
      if (part && !block) throw new ToolProblem('This part is gone. Read the text again.')
      await done(addNote({ ...note, block: block || null }))
      return { saved: true, link: reviewLink(note.id) }
    },
  }),
  aiTool({
    name: 'note_change',
    title: 'Change a review note',
    right: 'publish',
    kind: 'free',
    about:
      'Changes a note of your person that was not sent to the writer yet. Send all of its words, also what stays.',
    input: z.strictObject({
      id: id.describe('Of the note, from `post_read`.'),
      kind: z.enum(noteKinds),
      words: z.string().max(1_000),
      better: z.string().max(5_000).default(''),
    }),
    run: async ({ values }) => {
      await done(changeNote(values))
      return { saved: true }
    },
  }),
  aiTool({
    name: 'pictures_list',
    title: 'Find pictures',
    right: null,
    kind: 'read',
    about:
      'Pictures for guides, articles and pages, the newest first, with the words that describe them. It gives no photos of albums.',
    input: z.strictObject({
      text: z.string().max(100).optional().describe('Words in the description.'),
      before: id.optional().describe('`next` of the answer before.'),
    }),
    run: async ({ values, staff, db }) => {
      const owner = staff.writerFrom === 'community' ? staff.userId : undefined
      const { rows, more } = await sitePictures(db, { ...values, owner })
      const pictures = rows.map((row) => ({
        ...{ id: row.id, version: row.version, width: row.width, height: row.height },
        ...{ isYours: row.owner === staff.userId, describes: row.alt },
      }))
      return { next: more ? rows.at(-1)?.id : null, content: { pictures } }
    },
  }),
  aiTool({
    name: 'picture_describe',
    title: 'Describe a picture',
    right: 'write',
    kind: 'free',
    about:
      'Changes the description of a picture for people who cannot see it. Only for a picture that your person uploaded and that no published page shows. Do not guess: ask the person what it shows.',
    input: z.strictObject({ id, version, alt: z.string().max(300) }),
    run: async ({ values }) => {
      await done(describePicture(values))
      return { saved: true, link: siteLink('/dashboard/media') }
    },
  }),
]
