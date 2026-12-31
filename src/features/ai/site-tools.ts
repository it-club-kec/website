import 'server-only'
import { z } from 'zod'
import { clubYear, clubYears } from '@/features/people/queries'
import { noticeToEdit, staffNotices } from '@/features/site/notice-staff'
import { pageToEdit, staffPages } from '@/features/site/page-staff'
import { aiTool, ToolProblem } from '@/lib/ai/tool'
import type { Block } from '@/lib/blocks'
import { must } from '@/lib/db/must'
import { siteLink } from '@/lib/links'
import { toMarkdown } from '@/lib/markdown'

const id = z.int().positive()

export const siteTools = [
  aiTool({
    name: 'pages_list',
    title: 'List pages',
    right: 'pages',
    kind: 'read',
    about: 'The pages that people write in the dashboard, such as the privacy page.',
    input: z.strictObject({ show: z.enum(['draft', 'published', 'trash']).optional() }),
    run: async ({ values }) => ({ content: { pages: await staffPages(values.show) } }),
  }),
  aiTool({
    name: 'page_read',
    title: 'Read a page',
    right: 'pages',
    kind: 'read',
    about: 'One page as Markdown. There is no tool that changes a page: give the person the link.',
    input: z.strictObject({ id }),
    run: async ({ values, db }) => {
      const page = await pageToEdit(db, values.id)
      if (!page) throw new ToolProblem('There is no such page. `pages_list` shows them.')
      const { title, slug: link, blocks } = page.words
      return {
        ...{ id: page.id, state: page.state, link: siteLink(`/dashboard/pages/${page.id}`) },
        content: { markdown: toMarkdown({ title, link, blocks: JSON.parse(blocks) as Block[] }) },
      }
    },
  }),
  aiTool({
    name: 'notices_list',
    title: 'List notices',
    right: 'pages',
    kind: 'read',
    about: 'Notices of the site, the newest start first. `on` are the ones that visitors see now.',
    input: z.strictObject({
      show: z.enum(['draft', 'planned', 'on', 'ended', 'trash']).optional(),
      page: z.int().min(1).max(500).default(1),
    }),
    run: async ({ values: { show, page } }) => {
      const { more, notices } = await staffNotices(show, Date.now(), page - 1)
      return { nextPage: more ? page + 1 : null, content: { notices } }
    },
  }),
  aiTool({
    name: 'notice_read',
    title: 'Read a notice',
    right: 'pages',
    kind: 'read',
    about: 'The words, button and times of one notice.',
    input: z.strictObject({ id }),
    run: async ({ values, db }) => {
      const notice = await noticeToEdit(db, values.id)
      if (!notice) throw new ToolProblem('There is no such notice. `notices_list` shows them.')
      return {
        ...{ id: values.id, link: siteLink(`/dashboard/notices/${values.id}`) },
        content: notice.words,
      }
    },
  }),
  aiTool({
    name: 'team_read',
    title: 'Read the team',
    right: 'pages',
    kind: 'read',
    about:
      'The team of a year as the site shows it: names, titles and groups. The newest year without `year`. It gives no emails.',
    input: z.strictObject({ year: z.string().max(20).optional().describe('Like 26-27.') }),
    run: async ({ values }) => {
      const years = (await clubYears()).map(({ slug }) => slug)
      const year = values.year ?? years[0]
      const team = year && years.includes(year) ? await clubYear(year) : null
      if (!team) throw new ToolProblem(`There is no such year. The site has: ${years.join(', ')}.`)
      const people = team.members.map(({ name, title, group }) => ({ name, title, group }))
      return { years, year, link: siteLink('/dashboard/team'), content: { people } }
    },
  }),
  aiTool({
    name: 'certificates_list',
    title: 'List certificate groups',
    right: 'certificates',
    kind: 'read',
    about:
      'Groups of certificates, the newest first: how many people, how many got their email, wait or had a problem. It gives no names. Approving and sending is only for people.',
    input: z.strictObject({
      before: id.optional().describe('`next` of the answer before.'),
    }),
    run: async ({ values, db }) => {
      const rows = must(await db.rpc('ai_certificate_numbers', { p_before: values.before }))
      const shown = rows.slice(0, 20)
      return {
        next: rows.length > 20 ? shown.at(-1)?.id : null,
        link: siteLink('/dashboard/certificates'),
        content: { groups: shown },
      }
    },
  }),
]
