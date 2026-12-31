import type { Arena } from '@/features/dristi/arena'

export const club = 'KEC IT Club'
export const about =
  'The IT club run by students of Kathmandu Engineering College in Kathmandu, Nepal. Workshops, hackathons, CTF and projects. Beginners are welcome.'
/** What people also type to find us. */
export const otherName = 'Kathmandu Engineering College IT Club'

/**
 * The pages that are always there. Their own words, the sitemap and /llms.txt all come from here.
 * `inSearch` is a longer title for search results and the browser tab.
 */
export const publicPages = {
  about: {
    title: 'About',
    inSearch: 'About KEC IT Club at Kathmandu Engineering College',
    description:
      'Who KEC IT Club is, what we do and how to join. Workshops, hackathons, CTF, game contests and projects, run by students in Kathmandu.',
    path: '/about',
  },
  team: {
    title: 'Team',
    inSearch: 'Team: the students who run the club',
    description:
      'Meet the students who run KEC IT Club at Kathmandu Engineering College this year, and the teams of the years before them.',
    path: '/team',
  },
  events: {
    title: 'Events',
    inSearch: 'Events: workshops, hackathons and CTF',
    description:
      'Coming and past events of KEC IT Club at Kathmandu Engineering College: workshops, hackathons, CTF, game contests and talks.',
    path: '/events',
  },
  dristi: {
    title: 'Dristi',
    description:
      'Dristi is the festival of the clubs of Kathmandu Engineering College. IT Club brings a hackathon, a CTF, games and project demos.',
    path: '/dristi',
  },
  guides: {
    title: 'Guides',
    inSearch: 'Guides: learn to code step by step',
    description:
      'Free beginner guides from KEC IT Club. Learn to code, make a website or solve a CTF in short steps that you can follow along.',
    path: '/guides',
  },
  blog: {
    title: 'Blog',
    inSearch: 'Blog: stories and how-to articles',
    description:
      'Stories, opinions and how-to articles about code, design and events, written by the students of KEC IT Club and their friends.',
    path: '/blog',
  },
  gallery: {
    title: 'Gallery',
    inSearch: 'Gallery: photos of our events',
    description:
      'Photos of the workshops, hackathons, contests and talks of KEC IT Club at Kathmandu Engineering College.',
    path: '/gallery',
  },
  join: {
    title: 'Join the club',
    description:
      'Join KEC IT Club at Kathmandu Engineering College. Beginners are welcome. Fill in one short form, or get an email when joining opens.',
    path: '/join',
  },
  contact: {
    title: 'Contact us',
    description:
      'Find KEC IT Club at Kathmandu Engineering College, talk to us on Discord, or send us a question with the form.',
    path: '/contact',
  },
  certificates: {
    title: 'Check a certificate',
    description:
      'Type the number of a KEC IT Club certificate to check if it is real, who it was given to and for which event.',
    path: '/certificates',
  },
  privacy: {
    title: 'Privacy',
    description:
      'How KEC IT Club handles what it knows about you: what we ask for, who sees it, how long we keep it and what you can ask for.',
    path: '/privacy',
  },
} as const

export const arenaTitles: Record<Arena, string> = {
  hackathon: 'Hackathon',
  ctf: 'Capture the Flag',
  games: 'Games',
}

/** The event itself has a page under /events. This one is about its scores, so it says so. */
export const arenaPage = (arena: Arena, festival: string) => ({
  title: `${arenaTitles[arena]} at ${festival}`,
  description: `Scores, times and rules of the ${arenaTitles[arena]} at ${festival}, the festival of the clubs of Kathmandu Engineering College.`,
  path: `/dristi/${arena}` as const,
})
