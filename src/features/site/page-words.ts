/** What the pages and forms for written pages share. It has no Zod, because the browser gets it. */

export type PageState = 'draft' | 'published'

/** What the form holds. Blocks are JSON text, and `inMenu` is 'on' or ''. */
export type PageWords = { title: string; slug: string; inMenu: '' | 'on'; blocks: string }

/** The site has these itself, so a written page there would never show. `/privacy` waits for our text. */
const taken = [
  ...['about', 'api', 'app', 'blog', 'cancel-seat', 'certificates', 'contact', 'dashboard'],
  ...['dristi', 'events', 'forgot-password', 'gallery', 'guides', 'join', 'login', 'news', 'parts'],
  ...[
    'feedback',
    'leaderboards',
    'reset-password',
    'search',
    'secret-door',
    'sign-up',
    'team',
    'ticket',
  ],
]

export const isTaken = (slug: string) => taken.includes(slug.split('/')[0] ?? '')
