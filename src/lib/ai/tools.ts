import 'server-only'
import { z } from 'zod'
import { eventTools } from '@/features/ai/event-tools'
import { postTools } from '@/features/ai/post-tools'
import { siteTools } from '@/features/ai/site-tools'
import { roleNames } from '../auth/rights'
import { must } from '../db/must'
import { siteLink } from '../links'
import { aiTool } from './tool'

/** Every tool. Nothing else can be called. */
export const aiTools = [
  aiTool({
    name: 'my_access',
    title: 'What am I allowed to do?',
    right: null,
    kind: 'read',
    about:
      'Shows the role of the person you work for in the dashboard of KEC IT Club, and the rights this connection has. It changes nothing.',
    input: z.strictObject({}),
    run: async ({ staff }) => ({ role: roleNames[staff.role], rights: staff.rights }),
  }),
  aiTool({
    name: 'needs_you',
    title: 'What is waiting?',
    right: null,
    kind: 'read',
    about:
      'Numbers of what waits for the person today: texts to review, own drafts, new messages and more. A number that is missing means that this connection may not know it, not that there is nothing.',
    input: z.strictObject({}),
    run: async ({ db }) => {
      const [numbers] = must(await db.rpc('ai_needs_you'))
      const known = Object.entries(numbers ?? {}).filter(([, count]) => count !== null)
      return { waiting: Object.fromEntries(known), dashboard: siteLink('/dashboard') }
    },
  }),
  ...postTools,
  ...eventTools,
  ...siteTools,
]
