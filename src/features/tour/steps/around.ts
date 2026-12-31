import type { Section } from '@/components/dashboard/sections'
import type { Step } from '../step'

/** Neighbors in the menu, so one step can show them together. Each section needs one sentence here or a place in `notTold`. */
export const parts: { title: string; sections: Record<string, string> }[] = [
  {
    title: 'People who write to us',
    sections: {
      '/dashboard/inbox': 'Answer messages, and people who want to join the club.',
      '/dashboard/contacts': 'People who want news about events. Invite them from here.',
    },
  },
  {
    title: 'Events and what comes after',
    sections: {
      '/dashboard/events': 'Plan an event, see who signed up and check people in at the door.',
      '/dashboard/certificates': 'Make certificates for a group and send them by email.',
      '/dashboard/dristi':
        'Say if Dristi is on, counting down or without a date, and run its teams and scores.',
    },
  },
  {
    title: 'Writing',
    sections: {
      '/dashboard/guides': 'Lessons that show how to do something, step by step.',
      '/dashboard/blog': 'Articles and stories from the club.',
      '/dashboard/review': 'Read what others wrote, leave notes and publish it.',
    },
  },
  {
    title: 'The website',
    sections: {
      '/dashboard/team': 'Who is in the club team each year.',
      '/dashboard/pages': 'Extra pages, and the links of the website.',
      '/dashboard/media': 'Pictures, photo albums, and the photos that the home page shows.',
      '/dashboard/notices': 'Short news that visitors see on the home page.',
    },
  },
  {
    title: 'Sign-ups at a glance',
    sections: {
      '/dashboard/registrations': 'Pick an event and see everybody who signed up.',
    },
  },
  {
    title: 'Who works here',
    sections: {
      '/dashboard/people': 'Let new people in, and choose what each person can do.',
    },
  },
]

export const notTold = ['/dashboard', '/dashboard/settings']

const menu: Step = {
  // One button on a wide screen and one on a small, so a turned tablet stays on this step.
  at: ['menu-fold', 'menu-open'],
  title: 'This is your menu',
  text: 'It shows only the parts you can use. This button shows the names, or only the icons.',
}

const end: Step[] = [
  {
    at: 'theme',
    title: 'Light or dark',
    text: 'Choose what is easier for your eyes. This device remembers it.',
  },
  {
    at: 'account',
    title: 'Your account, and help',
    text: 'Your profile, your password and Log out are in here, and also this tour. Some pages have a button “How this page works”. Still stuck? Ask an admin.',
  },
]

/** `sections` are the ones in this person's menu. */
export function stepsAround(sections: readonly Pick<Section, 'label' | 'href'>[]): Step[] {
  const told = parts.flatMap(({ title, sections: words }): Step[] => {
    const seen = sections.flatMap(({ label, href }) =>
      words[href] ? [{ at: href, name: label, text: words[href] }] : [],
    )
    const [first, ...more] = seen
    if (!first) return []
    if (!more.length) return [{ at: first.at, title: first.name, text: first.text }]
    return [
      { at: seen.map(({ at }) => at), title, text: seen.map(({ name, text }) => ({ name, text })) },
    ]
  })
  return [menu, ...told, ...end]
}
